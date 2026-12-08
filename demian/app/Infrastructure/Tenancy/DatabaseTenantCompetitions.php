<?php
declare(strict_types=1);
namespace App\Infrastructure\Tenancy;

use App\Application\Tenancy\ContextDenied;
use Domain\Tenancy\Analytics\EventType;
use App\Application\Tenancy\ResolvedTenant;
use App\Application\Tenancy\StaffSessionService;
use Carbon\CarbonImmutable;
use DateTimeImmutable;
use Domain\Shared\Clock;
use Domain\Tenancy\Localization\CompetitionWindow;
use Domain\Tenancy\Staff\StaffRole;
use Illuminate\Support\Facades\DB;
use SensitiveParameter;

final readonly class DatabaseTenantCompetitions
{
    public function __construct(private StaffSessionService $sessions,private Clock $clock) {}

    private function uuid(string $value): void
    {
        if (!preg_match('/\A[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\z/D',$value)) throw new ContextDenied();
    }

    private function authorized(string $host,#[SensitiveParameter] string $token,callable $operation): mixed
    {
        if (!app()->environment('testing') || config('demian-coupons.dea23_fixture_enabled')!==true) throw new ContextDenied();
        $guarded=function (ResolvedTenant $actor) use ($operation): mixed {
            if ($actor->branchId!==null || !in_array($actor->role,[StaffRole::OrganizationOwner,StaffRole::OrganizationAdmin],true)) throw new ContextDenied();
            $tenant=DB::table('dea_tenants')->where('id',$actor->tenantId->value)->where('state','active')->lockForUpdate()->first();
            if (!$tenant || (int)$tenant->revision!==$actor->tenantRevision || DB::table('dea_legacy_migrations')->where('tenant_id',$actor->tenantId->value)->exists()) throw new ContextDenied();
            return $operation($actor);
        };
        if (config('demian-subscriptions.entitlements_fixture_enabled')===true) return app(DatabaseFeatureEntitlements::class)->protect($host,$token,\Domain\Tenancy\Subscription\FeatureEntitlement::CompetitionManage,$guarded);
        return DB::transaction(fn()=>$guarded($this->sessions->authenticate($host,$token)),3);
    }

    private function audit(ResolvedTenant $actor,string $action,string $id): void
    {
        DB::table('dea_authorization_audit')->insert(['tenant_id'=>$actor->tenantId->value,'actor_staff_id'=>$actor->staffId->value,'actor_membership_id'=>$actor->membershipId->value,'actor_role'=>$actor->role->value,'permission'=>$action,'resource_id'=>$id,'resource_revision'=>$actor->tenantRevision,'occurred_at'=>TenantRows::stamp($this->clock->now())]);
    }

    private function calendar(ResolvedTenant $actor,string $id): object
    {
        $this->uuid($id);
        $row=DB::table('dea_competitions')->where('tenant_id',$actor->tenantId->value)->where('id',$id)->lockForUpdate()->first();
        if (!$row || (int)$row->tenant_revision!==$actor->tenantRevision) throw new ContextDenied();
        if (DB::table('dea_native_calendars')->where(['tenant_id'=>$row->tenant_id,'competition_id'=>$row->id])->exists()) throw new ContextDenied();
        $this->clockTerms($row);
        return $row;
    }

    private function clockTerms(object $row): ?array
    {
        if ($row->clock_version===CompetitionWindow::UTC_VERSION && $row->clock_terms===null && $row->clock_digest===null) return null;
        if ($row->clock_version!==CompetitionWindow::LOCAL_VERSION || !is_string($row->clock_terms) || !is_string($row->clock_digest)) throw new ContextDenied();
        $terms=json_decode($row->clock_terms,true,8,JSON_THROW_ON_ERROR);
        $window=CompetitionWindow::restore($terms);
        if (TenantRows::stamp($window->starts)!==$row->starts_at || TenantRows::stamp($window->ends)!==$row->ends_at || !hash_equals($row->clock_digest,$this->clockDigest($row->tenant_id,$row->id,$terms))) throw new ContextDenied();
        return $terms;
    }

    private function clockDigest(string $tenant,string $id,array $terms): string
    {
        return hash('sha256',json_encode([$tenant,$id,$terms],JSON_THROW_ON_ERROR));
    }

    public function create(string $host,#[SensitiveParameter] string $token,string $id,string $game,string $rules,DateTimeImmutable $starts,DateTimeImmutable $ends,string $currency,int $budget,int $reward): void
    {
        $this->authorized($host,$token,fn(ResolvedTenant $a)=>$this->createFor($a,$id,$game,$rules,$starts,$ends,$currency,$budget,$reward,null));
    }

    public function createLocal(string $host,#[SensitiveParameter] string $token,string $id,string $game,string $rules,string $starts,string $ends,int $expectedConfig,string $currency,int $budget,int $reward): void
    {
        if (config('dea-localization.fixture_enabled')!==true) throw new ContextDenied();
        $this->authorized($host,$token,function(ResolvedTenant $a) use ($id,$game,$rules,$starts,$ends,$expectedConfig,$currency,$budget,$reward): void {
            $profile=app(DatabaseTenantConfiguration::class)->forAuthorizedTenant($a);
            if ($profile->revision!==$expectedConfig) throw new ContextDenied();
            $window=CompetitionWindow::fromLocal($profile,$starts,$ends);
            $this->createFor($a,$id,$game,$rules,$window->starts,$window->ends,$currency,$budget,$reward,$window->terms);
        });
    }

    public function clockPresentation(string $host,#[SensitiveParameter] string $token,string $id): array
    {
        return $this->authorized($host,$token,function(ResolvedTenant $a) use ($id): array {
            $row=$this->calendar($a,$id);
            return ['clock_version'=>$row->clock_version,'starts_at'=>$row->starts_at,'ends_at'=>$row->ends_at,'clock_terms'=>$this->clockTerms($row)];
        });
    }

    private function createFor(ResolvedTenant $a,string $id,string $game,string $rules,DateTimeImmutable $starts,DateTimeImmutable $ends,string $currency,int $budget,int $reward,?array $terms): void
    {
        $this->uuid($id);
        $utc=new \DateTimeZone('UTC');$starts=$starts->setTimezone($utc);$ends=$ends->setTimezone($utc);
        if (!preg_match('/\A[a-z0-9][a-z0-9._-]{0,39}\z/D',$game) || !preg_match('/\A[A-Za-z0-9][A-Za-z0-9._-]{0,39}\z/D',$rules) || !preg_match('/\A[A-Z]{3}\z/D',$currency) || $budget<1 || $budget>1000000000000 || $reward<1 || $reward>$budget || $ends<=$starts || $ends>$starts->modify('+31 days')) throw new ContextDenied();
        app(DatabaseTenantGameCatalog::class)->requireCompetition($a,$game,$rules,$starts);
        $from=TenantRows::stamp($starts);$until=TenantRows::stamp($ends);$tenant=$a->tenantId->value;
        if (DB::table('dea_competitions')->where('tenant_id',$tenant)->where('game_id',$game)->where('starts_at','<',$until)->where('ends_at','>',$from)->exists()) throw new ContextDenied();
        DB::table('dea_competitions')->insert(['tenant_id'=>$tenant,'id'=>$id,'game_id'=>$game,'rules_version'=>$rules,'starts_at'=>$from,'ends_at'=>$until,'currency'=>$currency,'budget_minor'=>$budget,'reward_minor'=>$reward,'reserved_minor'=>0,'tenant_revision'=>$a->tenantRevision,'state'=>'open','sealed_at'=>null,'clock_version'=>$terms===null?CompetitionWindow::UTC_VERSION:CompetitionWindow::LOCAL_VERSION,'clock_terms'=>$terms===null?null:json_encode($terms,JSON_THROW_ON_ERROR),'clock_digest'=>$terms===null?null:$this->clockDigest($tenant,$id,$terms)]);
        if (in_array($game,\Domain\Tenancy\Analytics\EventV1::GAMES,true)) app(DatabaseAnalyticsEvents::class)->capture($tenant,$a->tenantRevision,EventType::CompetitionCreated,$id,['game'=>$game]);
        $this->audit($a,'competition.calendar.create',$id);
    }

    public function importVerifiedRun(string $host,#[SensitiveParameter] string $token,string $id,string $runId): void
    {
        $this->uuid($runId);
        $this->authorized($host,$token,function (ResolvedTenant $a) use ($id,$runId): void {
            $c=$this->calendar($a,$id);
            if ($c->state!=='open') throw new ContextDenied();
            $r=DB::table('arcade_runs')->where('id',$runId)->where('status','verified')->lockForUpdate()->first();
            if (!$r || !$r->completed_at || !is_string($r->replay_hash) || !preg_match('/\A[0-9a-f]{64}\z/D',$r->replay_hash) || $r->game_id!==$c->game_id || $r->rules_version!==$c->rules_version || !DB::table('arcade_replays')->where('run_id',$runId)->exists()) throw new ContextDenied();
            $at=TenantRows::stamp(CarbonImmutable::parse($r->started_at,'UTC'));
            if ($at<$c->starts_at || $at>=$c->ends_at) throw new ContextDenied();
            $link=DB::table('dea_competition_player_links')->where('tenant_id',$a->tenantId->value)->where('legacy_player_id',$r->player_id)->lockForUpdate()->first();
            if (!$link || !preg_match('/\A[0-9a-f]{64}\z/D',$link->evidence_digest)) throw new ContextDenied();
            $member=DB::table('dea_player_memberships')->where('tenant_id',$a->tenantId->value)->where('id',$link->membership_id)->where('state','active')->lockForUpdate()->first();
            if (!$member || !DB::table('dea_identities')->where('id',$member->identity_id)->where('kind','player')->where('enabled',true)->lockForUpdate()->first()) throw new ContextDenied();
            $record=['tenant_id'=>$a->tenantId->value,'competition_id'=>$id,'membership_id'=>$link->membership_id,'run_id'=>$runId,'score'=>(int)$r->score,'replay_hash'=>$r->replay_hash,'rules_version'=>$r->rules_version,'achieved_at'=>$at];
            $existing=DB::table('dea_competition_scores')->where('run_id',$runId)->lockForUpdate()->first();
            if ($existing) {
                foreach ($record as $key=>$value) if ((string)$existing->$key!==(string)$value) throw new ContextDenied();
                return;
            }
            DB::table('dea_competition_scores')->insert($record);
            $this->audit($a,'competition.score.import',$id);
        });
    }

    private function rankings(object $c): array
    {
        $rows=DB::table('dea_competition_scores')->where('tenant_id',$c->tenant_id)->where('competition_id',$c->id)->orderByDesc('score')->orderBy('achieved_at')->orderBy('membership_id')->orderBy('run_id')->limit(10001)->get();
        if ($rows->count()>10000) throw new ContextDenied();
        $rank=[];$seen=[];
        foreach ($rows as $row) {
            if (isset($seen[$row->membership_id])) continue;
            $seen[$row->membership_id]=true;
            $rank[]=['membership_id'=>$row->membership_id,'score'=>(int)$row->score,'rank'=>count($rank)+1,'rules_version'=>$row->rules_version,'achieved_at'=>$row->achieved_at];
        }
        return $rank;
    }

    private function snapshotDigest(object $c): string
    {
        $rows=DB::table('dea_competition_scores')->where('tenant_id',$c->tenant_id)->where('competition_id',$c->id)->orderBy('run_id')->limit(10001)->get();
        if ($rows->count()>10000) throw new ContextDenied();
        $scores=$rows->map(fn($r)=>[$r->run_id,$r->membership_id,(int)$r->score,$r->replay_hash,$r->rules_version,$r->achieved_at])->all();
        $base=[$c->tenant_id,$c->id,$c->game_id,$c->rules_version,$c->starts_at,$c->ends_at,$c->currency,(int)$c->budget_minor,(int)$c->reward_minor,(int)$c->tenant_revision,$scores];
        $terms=$this->clockTerms($c);if ($terms!==null) $base[]=$terms;
        return hash('sha256',json_encode($base,JSON_THROW_ON_ERROR));
    }

    private function assertSealed(object $c): void
    {
        if ($c->state!=='sealed' || !is_string($c->seal_digest) || !hash_equals($c->seal_digest,$this->snapshotDigest($c))) throw new ContextDenied();
    }

    private function reconcile(object $c): void
    {
        // Bounded reconciliation of explicitly mapped synthetic source runs; never infer ownership.
        $from=TenantRows::parseTimestamp($c->starts_at);$until=TenantRows::parseTimestamp($c->ends_at);
        $rows=DB::table('arcade_runs as r')->join('dea_competition_player_links as l','l.legacy_player_id','=','r.player_id')->where('l.tenant_id',$c->tenant_id)->where('r.game_id',$c->game_id)->where('r.rules_version',$c->rules_version)->where('r.started_at','>=',$from->modify('-1 second')->format('Y-m-d H:i:s'))->where('r.started_at','<=',$until->modify('+1 second')->format('Y-m-d H:i:s'))->whereIn('r.status',['started','verified'])->orderBy('r.id')->limit(10001)->get(['r.id','r.status','r.started_at','r.expires_at','r.completed_at','r.score','r.replay_hash','l.membership_id']);
        if ($rows->count()>10000) throw new ContextDenied();
        $expected=0;
        foreach ($rows as $r) {
            $start=CarbonImmutable::parse($r->started_at,'UTC');
            if ($start<$from || $start>=$until) continue;
            if ($r->status==='started') {
                if (CarbonImmutable::parse($r->expires_at,'UTC')>$this->clock->now()) throw new ContextDenied();
                continue;
            }
            $score=DB::table('dea_competition_scores')->where('tenant_id',$c->tenant_id)->where('competition_id',$c->id)->where('run_id',$r->id)->first();
            if (!$score || !$r->completed_at || !is_string($r->replay_hash) || $score->membership_id!==$r->membership_id || (int)$score->score!==(int)$r->score || $score->replay_hash!==$r->replay_hash || $score->rules_version!==$c->rules_version || $score->achieved_at!==TenantRows::stamp($start) || !DB::table('arcade_replays')->where('run_id',$r->id)->exists()) throw new ContextDenied();
            $expected++;
        }
        if (DB::table('dea_competition_scores')->where('tenant_id',$c->tenant_id)->where('competition_id',$c->id)->count()!==$expected) throw new ContextDenied();
    }

    public function leaderboard(string $host,#[SensitiveParameter] string $token,string $id): array
    {
        return $this->authorized($host,$token,function (ResolvedTenant $a) use ($id): array {
            $c=$this->calendar($a,$id);
            if ($c->state==='sealed') $this->assertSealed($c);
            return array_slice($this->rankings($c),0,100);
        });
    }

    public function seal(string $host,#[SensitiveParameter] string $token,string $id): void
    {
        $this->authorized($host,$token,function (ResolvedTenant $a) use ($id): void {
            $c=$this->calendar($a,$id);
            if ($c->state==='sealed') { $this->assertSealed($c);return; }
            $now=TenantRows::stamp($this->clock->now());
            if ($now<$c->ends_at) throw new ContextDenied();
            $this->reconcile($c);
            $digest=$this->snapshotDigest($c);
            if (DB::table('dea_competitions')->where('tenant_id',$a->tenantId->value)->where('id',$id)->where('state','open')->update(['state'=>'sealed','sealed_at'=>$now,'seal_digest'=>$digest])!==1) throw new ContextDenied();
            $this->audit($a,'competition.calendar.seal',$id);
        });
    }

    /** Accounting reservation only; never issues, redeems or transfers a real reward. */
    public function reserve(string $host,#[SensitiveParameter] string $token,string $id,string $member,string $request): array
    {
        $this->uuid($member);$this->uuid($request);
        return $this->authorized($host,$token,function (ResolvedTenant $a) use ($id,$member,$request): array {
            $c=$this->calendar($a,$id);
            if ($a->role!==StaffRole::OrganizationOwner) throw new ContextDenied();
            $this->assertSealed($c);
            $q=DB::table('dea_competition_reservations')->where('tenant_id',$a->tenantId->value)->where('competition_id',$id);
            $amount=(int)$c->reward_minor;$used=(int)$c->reserved_minor;$budget=(int)$c->budget_minor;
            if ($amount<1 || $used<0 || $used>$budget || (int)(clone $q)->sum('amount_minor')!==$used) throw new ContextDenied();
            $old=(clone $q)->where('request_id',$request)->first();
            if ($old) {
                if ($old->membership_id!==$member) throw new ContextDenied();
                return ['amount_minor'=>(int)$old->amount_minor,'currency'=>$old->currency,'replay'=>true];
            }
            if ((clone $q)->where('membership_id',$member)->exists()) throw new ContextDenied();
            $eligible=false;$slots=intdiv((int)$c->budget_minor,(int)$c->reward_minor);
            foreach ($this->rankings($c) as $rank) if ($rank['membership_id']===$member && $rank['rank']<=$slots) { $eligible=true;break; }
            if (!$eligible || $amount<1 || $used>$budget-$amount || (int)(clone $q)->sum('amount_minor')!==$used) throw new ContextDenied();
            if (DB::table('dea_competitions')->where('tenant_id',$a->tenantId->value)->where('id',$id)->where('reserved_minor',$used)->update(['reserved_minor'=>$used+$amount])!==1) throw new ContextDenied();
            DB::table('dea_competition_reservations')->insert(['tenant_id'=>$a->tenantId->value,'competition_id'=>$id,'membership_id'=>$member,'request_id'=>$request,'amount_minor'=>$amount,'currency'=>$c->currency,'created_at'=>TenantRows::stamp($this->clock->now())]);
            $this->audit($a,'competition.reward.reserve',$id);
            return ['amount_minor'=>$amount,'currency'=>$c->currency,'replay'=>false];
        });
    }
}
