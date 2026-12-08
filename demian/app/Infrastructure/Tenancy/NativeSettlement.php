<?php
declare(strict_types=1);
namespace App\Infrastructure\Tenancy;

use App\Application\Tenancy\ContextDenied;
use Domain\Tenancy\Analytics\EventType;
use App\Application\Tenancy\ResolvedTenant;
use App\Application\Tenancy\StaffSessionService;
use App\Services\Arcade\RunnerReplayVerifier;
use App\Services\Arcade\ReplayTimeGuard;
use Domain\Arcade\WeeklyContent;
use Domain\Shared\Clock;
use Domain\Tenancy\Staff\StaffRole;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use SensitiveParameter;

final readonly class NativeSettlement
{
    public function __construct(private Clock $clock,private StaffSessionService $sessions,private NativeGameRuns $runs,private RunnerReplayVerifier $verifier) {}
    private function gate(): void
    {
        if (!app()->environment('testing') || config('dea-native-plane.fixture_enabled')!==true || config('dea-native-settlement.fixture_enabled')!==true || !LegacyHostBoundary::enabled()) throw new ContextDenied();
    }
    private function canonical(array $v): array
    {
        if (!array_is_list($v)) ksort($v);
        foreach ($v as &$item) if (is_array($item)) $item=$this->canonical($item);
        unset($item);
        return $v;
    }
    private function hash(array $v): string {return hash('sha256',json_encode($this->canonical($v),JSON_THROW_ON_ERROR));}
    private function uuid(string $v): void {if (!preg_match('/\A[0-9a-f]{8}-[0-9a-f]{4}-[47][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\z/D',$v)) throw new ContextDenied();}
    private function staff(string $host,#[SensitiveParameter] string $token,StaffRole $role,callable $fn,bool $competitionMutation=false): mixed
    {
        $this->gate();
        $guarded=function(ResolvedTenant $a) use ($role,$fn) {
            if ($a->role!==$role) throw new ContextDenied();
            $t=DB::table('dea_tenants')->where('id',$a->tenantId->value)->where('state','active')->lockForUpdate()->first();
            if (!$t || (int)$t->revision!==$a->tenantRevision || DB::table('dea_legacy_migrations')->where('tenant_id',$t->id)->exists()) throw new ContextDenied();
            LegacyHostBoundary::permitProvisioning($a->host);
            return $fn($a);
        };
        if ($competitionMutation && config('demian-subscriptions.entitlements_fixture_enabled')===true) return app(DatabaseFeatureEntitlements::class)->protect($host,$token,\Domain\Tenancy\Subscription\FeatureEntitlement::CompetitionManage,$guarded);
        return DB::transaction(fn()=>$guarded($this->sessions->authenticate($host,$token)),3);
    }
    private function audit(ResolvedTenant $a,string $permission,string $id,int $revision): void
    {
        DB::table('dea_authorization_audit')->insert(['tenant_id'=>$a->tenantId->value,'actor_staff_id'=>$a->staffId->value,'actor_membership_id'=>$a->membershipId->value,'actor_role'=>$a->role->value,'permission'=>$permission,'resource_id'=>$id,'resource_revision'=>$revision,'occurred_at'=>TenantRows::stamp($this->clock->now())]);
    }
    private function calendar(string $tenant,string $id,int $revision): object
    {
        $key=['tenant_id'=>$tenant,'id'=>$id];
        $c=DB::table('dea_competitions')->where($key)->lockForUpdate()->first();
        $scope=['tenant_id'=>$tenant,'competition_id'=>$id];
        if (!$c || (int)$c->tenant_revision!==$revision || $c->game_id!=='dino-run' || $c->clock_version!=='utc-window-v1' || $c->clock_terms!==null || $c->clock_digest!==null || !DB::table('dea_native_calendars')->where($scope)->exists() || DB::table('dea_competition_scores')->where($scope)->exists() || DB::table('dea_competition_reservations')->where($scope)->exists() || (int)$c->reserved_minor!==0) throw new ContextDenied();
        return $c;
    }
    /** Recompute every proof, including non-winning runs. Expired starts remain in source digest. */
    private function ranking(object $c,bool $closing): array
    {
        $key=['tenant_id'=>$c->tenant_id,'competition_id'=>$c->id];
        $rows=DB::table('dea_native_runs')->where($key)->orderBy('id')->limit(101)->lockForUpdate()->get();
        if ($rows->count()>100) throw new ContextDenied();
        $sources=[];$best=[];$verified=0;$at=$this->clock->now();
        foreach ($rows as $r) {
            if (!hash_equals($r->start_digest,$this->runs->startDigest($r)) || !hash_equals($r->rules_digest,$this->runs->rulesDigest()) || (int)$r->tenant_revision!==(int)$c->tenant_revision || $r->rules_version!==$c->rules_version || $r->started_at<$c->starts_at || $r->started_at>=$c->ends_at || $r->expires_at>$c->ends_at) throw new ContextDenied();
            $p=DB::table('dea_native_replays')->where(['tenant_id'=>$c->tenant_id,'run_id'=>$r->id])->first();
            if ($r->state==='started') {
                if ($p || $r->score!==null || $r->ticks!==null || $r->passed!==null || $r->replay_digest!==null || $r->completed_at!==null || ($closing && TenantRows::parseTimestamp($r->expires_at)>$at)) throw new ContextDenied();
                $sources[]=[$r->id,$r->start_digest,'started'];continue;
            }
            if ($r->state!=='verified' || !$p || !$r->completed_at || $r->completed_at<$r->started_at || $r->completed_at>=$r->expires_at || TenantRows::parseTimestamp($r->completed_at)>$at) throw new ContextDenied();
            $start=TenantRows::parseTimestamp($r->started_at);
            if ($this->verifier->versionAt($start)!==$r->rules_version) throw new ContextDenied();
            $raw=json_decode($p->transitions,true,16,JSON_THROW_ON_ERROR);$transitions=[];
            if (!is_array($raw) || !array_is_list($raw)) throw new ContextDenied();
            foreach ($raw as $v) {
                if (!is_array($v) || count($v)!==2 || !isset($v['tick'],$v['mask']) || !is_int($v['tick']) || !is_int($v['mask'])) throw new ContextDenied();
                $transitions[]=['tick'=>$v['tick'],'mask'=>$v['mask']];
            }
            $digest=hash('sha256',json_encode([$r->start_digest,(int)$r->ticks,$transitions],JSON_THROW_ON_ERROR));
            if (!hash_equals($digest,$p->digest) || !hash_equals($digest,$r->replay_digest)) throw new ContextDenied();
            ReplayTimeGuard::assertAllowed((int)$r->ticks,$start,TenantRows::parseTimestamp($r->completed_at));
            $week=$r->rules_version===WeeklyContent::version('dino-run')?WeeklyContent::index($start):null;
            $actual=$this->verifier->verify((int)$r->seed,(int)$r->width,(int)$r->ticks,$transitions,$week,$r->character);
            if ((int)$r->score!==$actual['score'] || (int)$r->passed!==$actual['passed']) throw new ContextDenied();
            $member=DB::table('dea_player_memberships as m')->join('dea_identities as i','i.id','=','m.identity_id')->where('m.tenant_id',$c->tenant_id)->where('m.id',$r->membership_id)->first(['m.state','i.enabled','i.kind','i.revision']);
            if (!$member || DB::table('dea_competition_player_links')->where(['tenant_id'=>$c->tenant_id,'membership_id'=>$r->membership_id])->exists()) throw new ContextDenied();
            $eligible=$member->state==='active' && (bool)$member->enabled && $member->kind==='player' && (int)$member->revision===(int)$r->identity_revision;
            $sources[]=[$r->id,$r->start_digest,$digest,(int)$r->score,(int)$r->ticks,(int)$r->passed,$r->completed_at];
            $verified++;
            if ($eligible) $best[]=['membership_id'=>$r->membership_id,'run_id'=>$r->id,'score'=>(int)$r->score,'completed_at'=>$r->completed_at];
        }
        usort($best,fn($a,$b)=>($b['score']<=>$a['score'])?:strcmp($a['completed_at'],$b['completed_at'])?:strcmp($a['run_id'],$b['run_id']));
        $rank=[];$seen=[];
        foreach ($best as $v) if (!isset($seen[$v['membership_id']])) {$seen[$v['membership_id']]=true;unset($v['completed_at']);$rank[]=$v+['rank'=>count($rank)+1];}
        return ['rank'=>$rank,'run_count'=>$rows->count(),'verified'=>$verified,'source_digest'=>$this->hash([$c->tenant_id,$c->id,$c->rules_version,$c->starts_at,$c->ends_at,$sources])];
    }
    private function couponHash(array $r): string
    {
        return $this->hash(array_intersect_key($r,array_flip(['tenant_id','id','competition_id','membership_id','branch_id','branch_revision','amount_minor','currency','issued_at','expires_at'])));
    }
    private function coupon(object $r): array
    {
        $v=(array)$r;foreach (['branch_revision','amount_minor'] as $k) $v[$k]=(int)$v[$k];
        if (!hash_equals($r->terms_digest,$this->couponHash($v))) throw new ContextDenied();
        return $v;
    }
    public function finalize(string $host,#[SensitiveParameter] string $token,string $competition,string $branch): array
    {
        $this->uuid($competition);$this->uuid($branch);
        return $this->staff($host,$token,StaffRole::OrganizationOwner,function(ResolvedTenant $a) use ($competition,$branch): array {
            $tenant=$a->tenantId->value;$key=['tenant_id'=>$tenant,'competition_id'=>$competition];
            $c=$this->calendar($tenant,$competition,$a->tenantRevision);
            $old=DB::table('dea_native_seals')->where($key)->first();
            if ($old) {if ($old->branch_id!==$branch) throw new ContextDenied();return $this->checkSeal($c,$old);}
            $at=TenantRows::stamp($this->clock->now());
            $b=DB::table('dea_branches')->where(['tenant_id'=>$tenant,'id'=>$branch,'state'=>'active'])->lockForUpdate()->first();
            if (!$b || $c->state!=='open' || $at<$c->ends_at || (int)$c->reward_minor<1 || (int)$c->budget_minor<(int)$c->reward_minor || (int)$c->budget_minor>1000000000000 || !preg_match('/\A[A-Z]{3}\z/D',$c->currency)) throw new ContextDenied();
            $ranking=$this->ranking($c,true);
            $winners=array_slice($ranking['rank'],0,intdiv((int)$c->budget_minor,(int)$c->reward_minor));
            $seal=$key+['branch_id'=>$branch,'branch_revision'=>(int)$b->revision,'tenant_revision'=>$a->tenantRevision,'budget_minor'=>(int)$c->budget_minor,'reward_minor'=>(int)$c->reward_minor,'currency'=>$c->currency,'run_count'=>$ranking['run_count'],'winner_count'=>count($winners),'issued_minor'=>count($winners)*(int)$c->reward_minor,'rank_snapshot'=>json_encode($ranking['rank'],JSON_THROW_ON_ERROR),'source_digest'=>$ranking['source_digest'],'sealed_at'=>$at];
            $seal['seal_digest']=$this->hash([$seal,$winners]);
            DB::table('dea_native_seals')->insert($seal);
            foreach ($winners as $w) {
                DB::table('dea_native_winners')->insert($key+$w+['amount_minor'=>(int)$c->reward_minor]);
                $coupon=$key+['id'=>(string)Str::uuid(),'membership_id'=>$w['membership_id'],'branch_id'=>$branch,'branch_revision'=>(int)$b->revision,'amount_minor'=>(int)$c->reward_minor,'currency'=>$c->currency,'issued_at'=>$at,'expires_at'=>TenantRows::stamp($this->clock->now()->modify('+7 days'))];
                $coupon['terms_digest']=$this->couponHash($coupon);
                DB::table('dea_native_coupons')->insert($coupon);
                app(DatabaseAnalyticsEvents::class)->capture($tenant,$a->tenantRevision,EventType::CouponIssued,$coupon['id'],['currency'=>$coupon['currency'],'amount_minor'=>$coupon['amount_minor']],$coupon['membership_id'],$branch);
            }
            if (DB::table('dea_competitions')->where(['tenant_id'=>$tenant,'id'=>$competition,'state'=>'open'])->update(['state'=>'sealed','sealed_at'=>$at,'seal_digest'=>$seal['seal_digest']])!==1) throw new ContextDenied();
            app(DatabaseAnalyticsEvents::class)->capture($tenant,$a->tenantRevision,EventType::CompetitionSealed,$competition,['game'=>'dino-run','winners'=>count($winners)],null,$branch);
            $this->audit($a,'native.competition.finalize',$competition,$a->tenantRevision);
            $c->state='sealed';$c->sealed_at=$at;$c->seal_digest=$seal['seal_digest'];
            return $this->checkSeal($c,(object)$seal);
        },true);
    }
    private function checkSeal(object $c,object $s): array
    {
        $key=['tenant_id'=>$c->tenant_id,'competition_id'=>$c->id];$row=(array)$s;
        foreach (['branch_revision','tenant_revision','budget_minor','reward_minor','run_count','winner_count','issued_minor'] as $k) $row[$k]=(int)$row[$k];
        $digest=$row['seal_digest'];unset($row['seal_digest']);
        $ranking=$this->ranking($c,true);
        if ($c->state!=='sealed' || $c->sealed_at!==$s->sealed_at || $c->seal_digest!==$digest || $ranking['source_digest']!==$s->source_digest || $ranking['run_count']!==$row['run_count'] || $row['tenant_revision']!==(int)$c->tenant_revision || $row['budget_minor']!==(int)$c->budget_minor || $row['reward_minor']!==(int)$c->reward_minor || $row['currency']!==$c->currency || $row['reward_minor']<1 || $row['issued_minor']>$row['budget_minor']) throw new ContextDenied();
        $snapshot=json_decode($row['rank_snapshot'],true,16,JSON_THROW_ON_ERROR);
        if (!is_array($snapshot) || !array_is_list($snapshot) || count($snapshot)>100 || $row['winner_count']!==min(count($snapshot),intdiv($row['budget_minor'],$row['reward_minor']))) throw new ContextDenied();
        $seen=[];
        foreach ($snapshot as $i=>$rank) {
            if (!is_array($rank) || count($rank)!==4 || !isset($rank['membership_id'],$rank['run_id'],$rank['score'],$rank['rank']) || $rank['rank']!==$i+1 || !is_int($rank['score']) || isset($seen[$rank['membership_id']])) throw new ContextDenied();
            $run=DB::table('dea_native_runs')->where($key+['id'=>$rank['run_id'],'membership_id'=>$rank['membership_id'],'state'=>'verified'])->first();
            if (!$run || (int)$run->score!==$rank['score']) throw new ContextDenied();
            $seen[$rank['membership_id']]=true;
        }
        $w=DB::table('dea_native_winners')->where($key)->orderBy('rank')->limit(101)->get();$winners=[];
        if ($w->count()!==$row['winner_count'] || $w->count()>100 || $row['issued_minor']!==$w->count()*$row['reward_minor']) throw new ContextDenied();
        foreach ($w as $i=>$winner) {
            if ((int)$winner->rank!==$i+1 || (int)$winner->amount_minor!==$row['reward_minor']) throw new ContextDenied();
            $winners[]=['membership_id'=>$winner->membership_id,'run_id'=>$winner->run_id,'score'=>(int)$winner->score,'rank'=>(int)$winner->rank];
            $coupon=DB::table('dea_native_coupons')->where($key+['membership_id'=>$winner->membership_id])->first();
            if (!$coupon) throw new ContextDenied();
            $this->coupon($coupon);
            if ($coupon->branch_id!==$row['branch_id'] || (int)$coupon->branch_revision!==$row['branch_revision'] || (int)$coupon->amount_minor!==$row['reward_minor'] || $coupon->currency!==$row['currency'] || $coupon->issued_at!==$row['sealed_at'] || $coupon->expires_at!==TenantRows::stamp(TenantRows::parseTimestamp($row['sealed_at'])->modify('+7 days'))) throw new ContextDenied();
        }
        if ($winners!==array_slice($snapshot,0,$row['winner_count']) || !hash_equals($digest,$this->hash([$row,$winners])) || DB::table('dea_native_coupons')->where($key)->count()!==count($winners)) throw new ContextDenied();
        return ['competition_id'=>$c->id,'currency'=>$row['currency'],'issued_minor'=>$row['issued_minor'],'winner_count'=>$row['winner_count'],'seal_digest'=>$digest];
    }
    /** Player receives only an own scoped coupon reference, never a globally redeemable bearer. */
    public function ownCoupons(array $context): array
    {
        $this->gate();
        if (DB::transactionLevel()<1) throw new ContextDenied();
        $rows=DB::table('dea_native_coupons')->where(['tenant_id'=>$context['tenant_id'],'membership_id'=>$context['membership_id']])->orderBy('id')->limit(101)->get();
        if ($rows->count()>100) throw new ContextDenied();
        return $rows->map(function($r) use ($context) {
            $v=$this->coupon($r);
            $c=$this->calendar($r->tenant_id,$r->competition_id,$context['tenant_revision']);
            $seal=DB::table('dea_native_seals')->where(['tenant_id'=>$r->tenant_id,'competition_id'=>$r->competition_id])->first();
            if (!$seal) throw new ContextDenied();
            $this->checkSeal($c,$seal);
            $receipt=DB::table('dea_native_receipts')->where(['tenant_id'=>$r->tenant_id,'coupon_id'=>$r->id])->first();
            if ($receipt) $this->receipt($receipt,$r);
            return array_intersect_key($v,array_flip(['id','competition_id','branch_id','currency','amount_minor','expires_at']))+['status'=>$receipt?'redeemed':($r->expires_at<=TenantRows::stamp($this->clock->now())?'expired':'issued')];
        })->all();
    }

    private function receipt(object $r,object $coupon): array
    {
        $row=(array)$r;
        foreach (['subtotal_minor','discount_minor'] as $k) $row[$k]=(int)$row[$k];
        $digest=$row['receipt_digest'];unset($row['receipt_digest']);
        if (!hash_equals($digest,$this->hash($row)) || $r->tenant_id!==$coupon->tenant_id || $r->coupon_id!==$coupon->id || $r->branch_id!==$coupon->branch_id || $r->currency!==$coupon->currency || $row['subtotal_minor']<(int)$coupon->amount_minor || $row['discount_minor']!==(int)$coupon->amount_minor || $r->redeemed_at<$coupon->issued_at || $r->redeemed_at>=$coupon->expires_at) throw new ContextDenied();
        return $row+['receipt_digest'=>$digest];
    }

    /** Fixed-value fixture coupon: no partial redemption, currency conversion, cash or payment. */
    public function redeem(string $host,#[SensitiveParameter] string $token,#[SensitiveParameter] string $couponId,string $request,int $subtotal,string $currency): array
    {
        $this->uuid($couponId);$this->uuid($request);
        if ($subtotal<1 || $subtotal>1000000000000) throw new ContextDenied();
        return $this->staff($host,$token,StaffRole::Cashier,function(ResolvedTenant $a) use ($couponId,$request,$subtotal,$currency): array {
            if (!$a->branchId || !$a->branchRevision) throw new ContextDenied();
            $tenant=$a->tenantId->value;
            $q=DB::table('dea_native_coupons')->where('tenant_id',$tenant)->where('id',$couponId);
            $coupon=$q->lockForUpdate()->first();
            if (!$coupon || $coupon->branch_id!==$a->branchId->value || (int)$coupon->branch_revision!==$a->branchRevision || $coupon->currency!==$currency || $subtotal<(int)$coupon->amount_minor) throw new ContextDenied();
            $this->coupon($coupon);
            $c=$this->calendar($tenant,$coupon->competition_id,$a->tenantRevision);
            $seal=DB::table('dea_native_seals')->where(['tenant_id'=>$tenant,'competition_id'=>$c->id])->first();
            if (!$seal) throw new ContextDenied();
            $this->checkSeal($c,$seal);
            $receipts=DB::table('dea_native_receipts')->where('tenant_id',$tenant);
            $old=(clone $receipts)->where('request_id',$request)->first();
            if ($old) {
                if ($old->coupon_id!==$couponId || $old->cashier_membership_id!==$a->membershipId->value || (int)$old->subtotal_minor!==$subtotal || $old->currency!==$currency) throw new ContextDenied();
                return $this->receipt($old,$coupon)+['replay'=>true];
            }
            $now=TenantRows::stamp($this->clock->now());
            if ($now<$coupon->issued_at || $now>=$coupon->expires_at || (clone $receipts)->where('coupon_id',$couponId)->exists()) throw new ContextDenied();
            $row=['tenant_id'=>$tenant,'id'=>(string)Str::uuid(),'coupon_id'=>$couponId,'branch_id'=>$a->branchId->value,'cashier_membership_id'=>$a->membershipId->value,'request_id'=>$request,'subtotal_minor'=>$subtotal,'discount_minor'=>(int)$coupon->amount_minor,'currency'=>$currency,'redeemed_at'=>$now];
            $row['receipt_digest']=$this->hash($row);
            DB::table('dea_native_receipts')->insert($row);
            app(DatabaseAnalyticsEvents::class)->capture($tenant,$a->tenantRevision,EventType::CouponRedeemed,$row['id'],['currency'=>$currency,'amount_minor'=>(int)$coupon->amount_minor],$coupon->membership_id,$row['branch_id']);
            $this->audit($a,'native.coupon.redeem',$couponId,$a->branchRevision);
            return $this->receipt((object)$row,$coupon)+['replay'=>false];
        });
    }
    public function verifyPosReceipt(string $tenant,int $revision,string $branch,int $branchRevision,string $id,string $currency,int $gross,int $discount,\DateTimeImmutable $soldAt): void
    {
        $this->gate();$this->uuid($id);
        if (DB::transactionLevel()<1 || config('dea-pos.fixture_enabled')!==true) throw new ContextDenied();
        $receipt=DB::table('dea_native_receipts')->where(['tenant_id'=>$tenant,'id'=>$id,'branch_id'=>$branch])->first();
        if (!$receipt) throw new ContextDenied();
        $coupon=DB::table('dea_native_coupons')->where(['tenant_id'=>$tenant,'id'=>$receipt->coupon_id,'branch_id'=>$branch])->first();
        if (!$coupon || (int)$coupon->branch_revision!==$branchRevision) throw new ContextDenied();
        $this->coupon($coupon);$c=$this->calendar($tenant,$coupon->competition_id,$revision);
        $seal=DB::table('dea_native_seals')->where(['tenant_id'=>$tenant,'competition_id'=>$c->id])->first();
        if (!$seal) throw new ContextDenied();$this->checkSeal($c,$seal);
        $v=$this->receipt($receipt,$coupon);
        if ($v['currency']!==$currency || $v['subtotal_minor']!==$gross || $v['discount_minor']!==$discount || abs(TenantRows::parseTimestamp($receipt->redeemed_at)->getTimestamp()-$soldAt->getTimestamp())>300) throw new ContextDenied();
    }

    public function customerValueEvidence(ResolvedTenant $actor,\DateTimeImmutable $from,\DateTimeImmutable $until): array
    {
        $this->gate();
        if (DB::transactionLevel()<1 || config('dea-customer-value.fixture_enabled')!==true || $actor->branchId!==null || !in_array($actor->role,[StaffRole::OrganizationOwner,StaffRole::OrganizationAdmin],true) || $from>=$until || $until>$this->clock->now() || $until->getTimestamp()-$from->getTimestamp()>91*86400) throw new ContextDenied();
        $tenant=$actor->tenantId->value;
        $t=DB::table('dea_tenants')->where('id',$tenant)->where('state','active')->lockForUpdate()->first();
        if (!$t || (int)$t->revision!==$actor->tenantRevision || DB::table('dea_legacy_migrations')->where('tenant_id',$tenant)->exists()) throw new ContextDenied();
        LegacyHostBoundary::permitProvisioning($actor->host);
        $rows=DB::table('dea_native_receipts')->where('tenant_id',$tenant)->where('redeemed_at','>=',TenantRows::stamp($from))->where('redeemed_at','<',TenantRows::stamp($until))->orderBy('redeemed_at')->orderBy('id')->limit(1001)->get();
        if ($rows->count()>1000) return ['rows'=>[],'truncated'=>true];
        $coupons=[];$seals=[];$out=[];
        foreach ($rows as $receipt) {
            $coupon=DB::table('dea_native_coupons')->where(['tenant_id'=>$tenant,'id'=>$receipt->coupon_id])->first();
            if (!$coupon || isset($coupons[$coupon->id])) throw new ContextDenied();
            $coupons[$coupon->id]=true;$this->coupon($coupon);
            if (!isset($seals[$coupon->competition_id])) {
                if (count($seals)>=20) return ['rows'=>[],'truncated'=>true];
                $calendar=$this->calendar($tenant,$coupon->competition_id,$actor->tenantRevision);
                $seal=DB::table('dea_native_seals')->where(['tenant_id'=>$tenant,'competition_id'=>$calendar->id])->first();
                if (!$seal) throw new ContextDenied();
                $this->checkSeal($calendar,$seal);$seals[$coupon->competition_id]=true;
            }
            $v=$this->receipt($receipt,$coupon);
            $at=TenantRows::parseTimestamp($receipt->redeemed_at);
            if ($at<$from || $at>=$until || $v['subtotal_minor']<1 || $v['subtotal_minor']>1000000000000 || $v['discount_minor']<1 || $v['discount_minor']>$v['subtotal_minor'] || !preg_match('/\\A[A-Z]{3}\\z/D',$v['currency'])) throw new ContextDenied();
            $out[]=['subject'=>$coupon->membership_id,'receipt'=>$receipt->id,'currency'=>$v['currency'],'gross_minor'=>$v['subtotal_minor'],'discount_minor'=>$v['discount_minor']];
        }
        return ['rows'=>$out,'truncated'=>false];
    }

    public function campaignEvidence(ResolvedTenant $actor,\DateTimeImmutable $from,\DateTimeImmutable $split,\DateTimeImmutable $until): array
    {
        $this->gate();
        if (DB::transactionLevel()<1 || config('dea-campaigns.fixture_enabled')!==true || $actor->branchId!==null || !in_array($actor->role,[StaffRole::OrganizationOwner,StaffRole::OrganizationAdmin],true) || $from>=$split || $split>=$until || $until>$this->clock->now() || $until->getTimestamp()-$from->getTimestamp()>183*86400) throw new ContextDenied();
        $tenant=$actor->tenantId->value;
        $t=DB::table('dea_tenants')->where('id',$tenant)->where('state','active')->lockForUpdate()->first();
        if (!$t || (int)$t->revision!==$actor->tenantRevision || DB::table('dea_legacy_migrations')->where('tenant_id',$tenant)->exists()) throw new ContextDenied();
        LegacyHostBoundary::permitProvisioning($actor->host);
        $start=TenantRows::stamp($from);$middle=TenantRows::stamp($split);$end=TenantRows::stamp($until);
        $seals=DB::table('dea_native_seals')->where('tenant_id',$tenant)->where('sealed_at','>=',$start)->where('sealed_at','<',$end)->orderBy('sealed_at')->orderBy('competition_id')->limit(21)->get();
        if ($seals->count()>20) return ['rows'=>[],'truncated'=>true];
        $out=[];
        foreach ($seals as $seal) {
            $key=['tenant_id'=>$tenant,'competition_id'=>$seal->competition_id];
            $c=$this->calendar($tenant,$seal->competition_id,$actor->tenantRevision);
            $checked=$this->checkSeal($c,$seal);
            $sealed=TenantRows::parseTimestamp($seal->sealed_at);$period=$seal->sealed_at<$middle?'previous':'current';$cutoff=$period==='previous'?$split:$until;
            $expiry=$sealed->modify('+7 days');$mature=$expiry<=$cutoff;$at=TenantRows::stamp($cutoff);
            if ($seal->sealed_at<$start || $seal->sealed_at>=$end || !preg_match('/\\A[A-Z]{3}\\z/D',$checked['currency'])) throw new ContextDenied();
            $runs=DB::table('dea_native_runs')->where($key)->where('state','verified')->get(['membership_id']);
            $participants=array_values(array_unique($runs->pluck('membership_id')->all()));
            $coupons=DB::table('dea_native_coupons')->where($key)->limit(101)->get();
            if ($coupons->count()!==$checked['winner_count'] || $coupons->count()>100) throw new ContextDenied();
            $redeemed=0;$expired=0;$outstanding=0;$gross=0;$discount=0;$redeemers=[];
            foreach ($coupons as $coupon) {
                $this->coupon($coupon);$amount=(int)$coupon->amount_minor;
                if ($amount<1 || $amount>1000000000000 || $coupon->expires_at!==TenantRows::stamp($expiry)) throw new ContextDenied();
                $receipts=DB::table('dea_native_receipts')->where(['tenant_id'=>$tenant,'coupon_id'=>$coupon->id])->limit(2)->get();
                if ($receipts->count()>1) throw new ContextDenied();
                $receipt=$receipts->first();
                if ($receipt) {
                    $v=$this->receipt($receipt,$coupon);$when=TenantRows::parseTimestamp($receipt->redeemed_at);
                    if ($when>$this->clock->now() || $v['subtotal_minor']<1 || $v['subtotal_minor']>1000000000000 || $v['discount_minor']<1 || $v['discount_minor']>$v['subtotal_minor']) throw new ContextDenied();
                    if ($receipt->redeemed_at<$at) {$redeemed++;$gross+=$v['subtotal_minor'];$discount+=$v['discount_minor'];$redeemers[]=$coupon->membership_id;continue;}
                }
                if ($expiry<=$cutoff) $expired++;else $outstanding++;
            }
            if ($redeemed+$expired+$outstanding!==$checked['winner_count'] || ($redeemed+$expired+$outstanding)*(int)$seal->reward_minor!==$checked['issued_minor'] || $discount!==$redeemed*(int)$seal->reward_minor) throw new ContextDenied();
            $out[]=['period'=>$period,'competition'=>$c->id,'currency'=>$checked['currency'],'sealed_at'=>$seal->sealed_at,'mature'=>$mature,'budget_minor'=>(int)$seal->budget_minor,'issued_minor'=>$checked['issued_minor'],'issued'=>$checked['winner_count'],'verified_runs'=>$runs->count(),'participants'=>$participants,'redeemers'=>$redeemers,'redeemed'=>$redeemed,'expired'=>$expired,'outstanding'=>$outstanding,'gross_minor'=>$gross,'discount_minor'=>$discount];
        }
        return ['rows'=>$out,'truncated'=>false];
    }

    public function reconcile(string $host,#[SensitiveParameter] string $token,string $competition): array
    {
        $this->uuid($competition);
        return $this->staff($host,$token,StaffRole::OrganizationOwner,function(ResolvedTenant $a) use ($competition): array {
            $c=$this->calendar($a->tenantId->value,$competition,$a->tenantRevision);
            $key=['tenant_id'=>$c->tenant_id,'competition_id'=>$c->id];
            $seal=DB::table('dea_native_seals')->where($key)->first();
            if (!$seal) throw new ContextDenied();
            $out=$this->checkSeal($c,$seal);$redeemed=0;$expired=0;$outstanding=0;$count=0;
            $at=TenantRows::stamp($this->clock->now());
            foreach (DB::table('dea_native_coupons')->where($key)->get() as $coupon) {
                $receipt=DB::table('dea_native_receipts')->where(['tenant_id'=>$c->tenant_id,'coupon_id'=>$coupon->id])->first();
                if ($receipt) {
                    $v=$this->receipt($receipt,$coupon);
                    $redeemed+=$v['discount_minor'];$count++;
                } elseif ($coupon->expires_at<=$at) $expired+=(int)$coupon->amount_minor;
                else $outstanding+=(int)$coupon->amount_minor;
            }
            if ($redeemed+$expired+$outstanding!==$out['issued_minor']) throw new ContextDenied();
            return $out+['budget_minor'=>(int)$seal->budget_minor,'redeemed_minor'=>$redeemed,'expired_minor'=>$expired,'outstanding_minor'=>$outstanding,'receipt_count'=>$count,'production_authorized'=>false];
        });
    }
    public function leaderboard(string $host,#[SensitiveParameter] string $token,string $competition): array
    {
        $this->uuid($competition);
        return $this->staff($host,$token,StaffRole::OrganizationOwner,function(ResolvedTenant $a) use ($competition): array {
            $c=$this->calendar($a->tenantId->value,$competition,$a->tenantRevision);
            if ($c->state==='sealed') {
                $s=DB::table('dea_native_seals')->where(['tenant_id'=>$c->tenant_id,'competition_id'=>$c->id])->first();
                if (!$s) throw new ContextDenied();
                $this->checkSeal($c,$s);
                return array_map(fn($v)=>['rank'=>$v['rank'],'score'=>$v['score']],json_decode($s->rank_snapshot,true,16,JSON_THROW_ON_ERROR));
            }
            return array_map(fn($v)=>['rank'=>$v['rank'],'score'=>$v['score']],$this->ranking($c,false)['rank']);
        });
    }

    /** Internal authenticated player transaction, no owner-only identifiers in response. */
    public function playerRanking(array $context,string $competition): array
    {
        $this->gate();$this->uuid($competition);
        if (DB::transactionLevel()<1) throw new ContextDenied();
        $c=$this->calendar($context['tenant_id'],$competition,$context['tenant_revision']);
        if ($c->state==='sealed') {
            $s=DB::table('dea_native_seals')->where(['tenant_id'=>$c->tenant_id,'competition_id'=>$c->id])->first();
            if (!$s) throw new ContextDenied();
            $this->checkSeal($c,$s);
            $rank=json_decode($s->rank_snapshot,true,16,JSON_THROW_ON_ERROR);
        } elseif ($c->state==='open') $rank=$this->ranking($c,false)['rank'];
        else throw new ContextDenied();
        $top=[];$mine=null;
        foreach ($rank as $row) {
            $entry=['rank'=>$row['rank'],'score'=>$row['score']];
            $top[]=$entry;
            if ($row['membership_id']===$context['membership_id']) $mine=$entry;
        }
        return ['state'=>$c->state,'top'=>$top,'mine'=>$mine];
    }
}
