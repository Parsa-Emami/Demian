<?php
declare(strict_types=1);
namespace App\Infrastructure\Tenancy;

use App\Application\Tenancy\ContextDenied;
use Domain\Shared\Clock;
use Domain\Tenancy\Scope;
use Illuminate\Support\Facades\DB;
use Illuminate\Database\Query\Builder;

final readonly class DatabasePlayerPrivacy
{
    public const MAX_REQUESTS=20;
    public const MAX_EXPORT_ROWS=100;
    private const KINDS=['access','erasure'];
    private const REASONS=['financial_dispute','security_investigation','legal_review'];
    private const DECISIONS=['defer_review','restrict_and_redact'];

    public function __construct(private Clock $clock) {}

    private function uuid(string $id): void
    {
        if (!preg_match('/\A[a-f0-9]{8}-[a-f0-9]{4}-[47][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}\z/D',$id)) throw new ContextDenied();
    }

    private function member(Scope $scope,string $membership,bool $active=true): array
    {
        if (!app()->environment('testing') || config('dea-privacy.fixture_enabled')!==true || config('dea-player-boundary.fixture_enabled')!==true || config('dea-native-plane.fixture_enabled')!==true || !LegacyHostBoundary::enabled() || DB::transactionLevel()<1) throw new ContextDenied();
        $tenant=$scope->tenantId()->value;$this->uuid($membership);
        if (!DB::table('dea_tenants')->where('id',$tenant)->where('state','active')->lockForUpdate()->first() || DB::table('dea_legacy_migrations')->where('tenant_id',$tenant)->exists()) throw new ContextDenied();
        $key=['tenant_id'=>$tenant,'membership_id'=>$membership];
        $m=DB::table('dea_player_memberships')->where(['tenant_id'=>$tenant,'id'=>$membership])->lockForUpdate()->first();
        if (!$m || ($active&&$m->state!=='active') || !DB::table('dea_native_players')->where($key)->lockForUpdate()->first() || DB::table('dea_competition_player_links')->where($key)->exists()) throw new ContextDenied();
        return $key;
    }

    private function result(object $r,bool $duplicate=false): array
    {
        return ['request_id'=>$r->id,'kind'=>$r->kind,'state'=>$r->state,'revision'=>(int)$r->revision,'created_at'=>$r->created_at,'changed_at'=>$r->changed_at,'decision'=>$r->decision,'duplicate'=>$duplicate,'erasure_completed'=>false,'production_authorized'=>false];
    }

    private function requests(array $key): Builder {return DB::table('dea_privacy_requests')->where($key);}
    private function holds(array $key): Builder {return DB::table('dea_privacy_holds')->where($key);}

    public function request(Scope $scope,string $membership,string $id,string $kind): array
    {
        $key=$this->member($scope,$membership);$this->uuid($id);
        if (!in_array($kind,self::KINDS,true)) throw new ContextDenied();
        $old=DB::table('dea_privacy_requests')->where(['tenant_id'=>$key['tenant_id'],'id'=>$id])->lockForUpdate()->first();
        if ($old) {
            if ($old->membership_id!==$membership || $old->kind!==$kind) throw new ContextDenied();
            return $this->result($old,true);
        }
        if ($this->requests($key)->limit(self::MAX_REQUESTS)->get(['id'])->count()>=self::MAX_REQUESTS || $this->requests($key)->where('kind',$kind)->whereIn('state',['requested','deferred'])->exists()) throw new ContextDenied();
        $at=TenantRows::stamp($this->clock->now());
        $row=$key+['id'=>$id,'kind'=>$kind,'state'=>'requested','revision'=>1,'created_at'=>$at,'changed_at'=>$at,'decision'=>null];
        DB::table('dea_privacy_requests')->insert($row);
        return $this->result((object)$row);
    }

    private function bounded(Builder $q,array $columns): array
    {
        $rows=$q->limit(self::MAX_EXPORT_ROWS+1)->get($columns);
        if ($rows->count()>self::MAX_EXPORT_ROWS) throw new ContextDenied();
        return $rows->map(static fn($row)=>(array)$row)->all();
    }

    public function export(Scope $scope,string $membership,string $id): array
    {
        $key=$this->member($scope,$membership);$this->uuid($id);
        $r=$this->requests($key)->where('id',$id)->lockForUpdate()->first();
        if (!$r || $r->kind!=='access' || !in_array($r->state,['requested','exported'],true)) throw new ContextDenied();
        $profile=DB::table('dea_native_players')->where($key)->first(['display_name','policy_version','accepted_at']);
        $runs=$this->bounded(DB::table('dea_native_runs')->where($key)->orderBy('id'),['competition_id','character','state','score','started_at','completed_at']);
        $practice=$this->bounded(DB::table('dea_native_turn_runs')->where($key)->orderBy('id'),['game_id','state','score','started_at','completed_at']);
        $coupons=$this->bounded(DB::table('dea_native_coupons')->where($key)->orderBy('id'),['competition_id','amount_minor','currency','issued_at','expires_at']);
        $receipts=$this->bounded(DB::table('dea_native_receipts as r')->join('dea_native_coupons as c',function($j){$j->on('r.tenant_id','=','c.tenant_id')->on('r.coupon_id','=','c.id');})->where('c.tenant_id',$key['tenant_id'])->where('c.membership_id',$membership)->orderBy('r.id'),['r.subtotal_minor','r.discount_minor','r.currency','r.redeemed_at']);
        $requests=$this->bounded($this->requests($key)->orderBy('id'),['id','kind','state','created_at','changed_at','decision']);
        if (count($runs)+count($practice)+count($coupons)+count($receipts)+count($requests)>self::MAX_EXPORT_ROWS) throw new ContextDenied();
        $at=TenantRows::stamp($this->clock->now());
        if ($r->state==='requested') {
            if ($at<$r->changed_at || $this->requests($key)->where('id',$id)->where('revision',1)->where('state','requested')->update(['state'=>'exported','revision'=>2,'changed_at'=>$at,'decision'=>'limited_export'])!==1) throw new ContextDenied();
            $r=$this->requests($key)->where('id',$id)->first();
            foreach ($requests as &$item) if ($item['id']===$id) {$item['state']='exported';$item['changed_at']=$at;$item['decision']='limited_export';}
            unset($item);
        }
        return ['schema'=>1,'request'=>$this->result($r),'generated_at'=>$at,'scope'=>'own_native_player','profile'=>(array)$profile,'ranked_runs'=>$runs,'practice_runs'=>$practice,'coupons'=>$coupons,'receipts'=>$receipts,'requests'=>$requests,'coverage'=>'allowlisted_native_summary_not_complete_subject_access','excluded'=>['credential_digests','replay_proofs','coupon_capabilities','cashier_identity','other_subjects','internal_security_evidence','legacy_data','external_sources'],'production_authorized'=>false];
    }

    public function hold(Scope $scope,string $membership,string $id,string $reason,bool $release): array
    {
        $key=$this->member($scope,$membership,false);$this->uuid($id);
        if (!in_array($reason,self::REASONS,true)) throw new ContextDenied();
        $old=DB::table('dea_privacy_holds')->where(['tenant_id'=>$key['tenant_id'],'id'=>$id])->lockForUpdate()->first();
        $at=TenantRows::stamp($this->clock->now());$duplicate=false;
        if ($old) {
            if ($old->membership_id!==$membership || $old->reason!==$reason || $at<$old->placed_at) throw new ContextDenied();
            if ($release && $old->released_at===null) {
                if ($this->holds($key)->where('id',$id)->whereNull('released_at')->update(['released_at'=>$at])!==1) throw new ContextDenied();
            } elseif (!$release && $old->released_at!==null) throw new ContextDenied();
            else $duplicate=true;
        } else {
            if ($release || $this->holds($key)->limit(self::MAX_REQUESTS)->get(['id'])->count()>=self::MAX_REQUESTS) throw new ContextDenied();
            DB::table('dea_privacy_holds')->insert($key+['id'=>$id,'reason'=>$reason,'placed_at'=>$at,'released_at'=>null]);
        }
        return ['hold_id'=>$id,'active'=>$this->holds($key)->whereNull('released_at')->exists(),'duplicate'=>$duplicate,'production_authorized'=>false];
    }

    public function review(Scope $scope,string $membership,string $id,int $revision,string $decision): array
    {
        $key=$this->member($scope,$membership,false);$this->uuid($id);
        if (!in_array($decision,self::DECISIONS,true) || $revision<1 || $revision>=PHP_INT_MAX) throw new ContextDenied();
        $r=$this->requests($key)->where('id',$id)->lockForUpdate()->first();
        if (!$r || $r->kind!=='erasure') throw new ContextDenied();
        if ((int)$r->revision===$revision+1 && $r->decision===$decision) return $this->result($r,true);
        if ((int)$r->revision!==$revision || !in_array($r->state,['requested','deferred'],true)) throw new ContextDenied();
        $at=TenantRows::stamp($this->clock->now());
        if ($at<$r->changed_at || $revision>=100) throw new ContextDenied();
        $state='deferred';
        if ($decision==='restrict_and_redact') {
            if ($this->holds($key)->whereNull('released_at')->exists()) throw new ContextDenied();
            foreach (['dea_native_runs','dea_native_turn_runs','dea_native_coupons','dea_native_winners','dea_competition_scores','dea_competition_reservations'] as $table) if (DB::table($table)->where($key)->exists()) throw new ContextDenied();
            if (DB::table('dea_player_memberships')->where(['tenant_id'=>$key['tenant_id'],'id'=>$membership,'state'=>'active'])->update(['state'=>'revoked'])!==1) throw new ContextDenied();
            DB::table('dea_native_players')->where($key)->update(['display_name'=>'Removed player']);
            foreach (['dea_player_sessions','dea_player_enrollments','dea_native_recovery'] as $table) DB::table($table)->where($key)->whereNull('closed_at')->update(['closed_at'=>$at]);
            DB::table('dea_player_qr_challenges')->where($key)->whereNull('consumed_at')->update(['consumed_at'=>$at]);
            $state='restricted_profile_redacted';
        }
        if ($this->requests($key)->where('id',$id)->where('revision',$revision)->update(['state'=>$state,'decision'=>$decision,'revision'=>$revision+1,'changed_at'=>$at])!==1) throw new ContextDenied();
        return $this->result($this->requests($key)->where('id',$id)->first());
    }
}
