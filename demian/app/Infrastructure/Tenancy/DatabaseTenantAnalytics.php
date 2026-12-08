<?php
declare(strict_types=1);
namespace App\Infrastructure\Tenancy;

use App\Application\Analytics\TenantAnalyticsWindow;
use App\Application\Tenancy\ContextDenied;
use App\Application\Tenancy\Permission;
use App\Application\Tenancy\ResolvedTenant;
use App\Application\Tenancy\TenantPermissionPolicy;
use Domain\Shared\Clock;
use Domain\Tenancy\Subscription\FeatureEntitlement;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;
use SensitiveParameter;

final readonly class DatabaseTenantAnalytics
{
    private const ROW_LIMIT=10000;

    public function __construct(private DatabaseFeatureEntitlements $entitlements,private TenantPermissionPolicy $policy,private DatabaseTenantConfiguration $configuration,private Clock $clock) {}

    public function snapshot(string $host,#[SensitiveParameter] string $token,int $days,?string $branch=null): array
    {
        if (!app()->environment('testing') || config('dea-analytics.fixture_enabled')!==true || !LegacyHostBoundary::enabled() || !in_array($days,[7,30,90],true)) throw new ContextDenied();
        if ($branch!==null && !preg_match('/\A[a-f0-9]{8}-[a-f0-9]{4}-[47][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}\z/D',$branch)) throw new ContextDenied();
        return $this->entitlements->protect($host,$token,FeatureEntitlement::ReportsRead,function(ResolvedTenant $actor) use ($days,$branch): array {
            $this->policy->tenant($actor,$actor->tenantId,Permission::TenantRead);
            $tenant=$actor->tenantId->value;
            if (DB::table('dea_legacy_migrations')->where('tenant_id',$tenant)->exists()) throw new ContextDenied();
            if ($branch!==null) {
                $row=DB::table('dea_branches')->where('tenant_id',$tenant)->where('id',$branch)->where('state','active')->lockForUpdate()->first();
                if (!$row) throw new ContextDenied();
                $this->policy->branch($actor,TenantRows::branch($row)->snapshot(),Permission::BranchRead);
            }
            $now=$this->clock->now();
            $profile=$this->configuration->forAuthorizedTenant($actor);
            $window=new TenantAnalyticsWindow($days,$profile->timezone,$now);
            $from=TenantRows::stamp($window->from);$until=TenantRows::stamp($window->until);
            $report=['schema'=>1,'scope'=>$branch===null?'organization':'branch','days'=>$days,'locale'=>$profile->locale,'timezone'=>$profile->timezone,'configuration_revision'=>$profile->revision,
                'from_utc'=>$from,'until_exclusive_utc'=>$until,'generated_at'=>TenantRows::stamp($now),'production_authorized'=>false,
                'engagement'=>$branch===null?$this->engagement($tenant,$from,$until):null,
                'competitions'=>$this->competitions($tenant,$branch,$from,$until),'coupons'=>$this->coupons($tenant,$branch,$from,$until),
                'receipts'=>$this->receipts($tenant,$branch,$from,$until),
                'coverage'=>['source'=>'native-fixture-records','legacy_included'=>false,'practice_included'=>false,'branch_engagement_attributable'=>false,'financial_reconciliation'=>false,'total_cafe_revenue'=>null,'profit'=>null,'retention'=>null,
                    'window'=>'Complete tenant calendar days; UTC half-open interval. Verified run starts and completions before cutoff. Coupon issuance and receipt redemption are separate flows. Counts reflect current stored records; not historical as-of reconstruction.']];
            DB::table('dea_authorization_audit')->insert(['tenant_id'=>$tenant,'actor_staff_id'=>$actor->staffId->value,'actor_membership_id'=>$actor->membershipId->value,'actor_role'=>$actor->role->value,'permission'=>'analytics.read','resource_id'=>$branch??$tenant,'resource_revision'=>$actor->tenantRevision,'occurred_at'=>TenantRows::stamp($now)]);
            return $report;
        });
    }

    private function bounded(Builder $q,array $columns): iterable
    {
        $rows=$q->limit(self::ROW_LIMIT+1)->get($columns);
        if ($rows->count()>self::ROW_LIMIT) throw new ContextDenied();
        return $rows;
    }

    private function within(Builder $q,string $column,string $from,string $until): Builder
    {
        return $q->where($column,'>=',$from)->where($column,'<',$until);
    }

    private function engagement(string $tenant,string $from,string $until): array
    {
        $q=DB::table('dea_native_runs as r')->join('dea_competitions as c',function($j){$j->on('c.tenant_id','=','r.tenant_id')->on('c.id','=','r.competition_id');})
            ->join('dea_native_replays as p',function($j){$j->on('p.tenant_id','=','r.tenant_id')->on('p.run_id','=','r.id');})
            ->where('r.tenant_id',$tenant)->where('r.state','verified')->whereNotNull('r.completed_at')->where('r.completed_at','<',$until)->whereColumn('r.completed_at','>=','r.started_at')->whereColumn('r.replay_digest','p.digest')->whereColumn('r.rules_version','c.rules_version');
        $players=[];$games=[];$runs=0;
        foreach ($this->bounded($this->within($q,'r.started_at',$from,$until),['r.membership_id','c.game_id']) as $r) {
            if (!preg_match('/\A[a-z0-9][a-z0-9._-]{0,39}\z/D',$r->game_id)) throw new ContextDenied();
            $players[$r->membership_id]=true;$runs++;
            $games[$r->game_id]??=['runs'=>0,'players'=>[]];
            $games[$r->game_id]['runs']++;$games[$r->game_id]['players'][$r->membership_id]=true;
        }
        ksort($games);$byGame=[];
        foreach ($games as $game=>$v) $byGame[]=['game_id'=>$game,'verified_runs'=>$v['runs'],'active_players'=>count($v['players'])];
        return ['verified_runs'=>$runs,'active_players'=>count($players),'runs_per_active_player'=>$players===[]?null:round($runs/count($players),2),'games'=>$byGame];
    }

    private function competitions(string $tenant,?string $branch,string $from,string $until): array
    {
        $q=DB::table('dea_native_seals')->where('tenant_id',$tenant);
        if ($branch!==null) $q->where('branch_id',$branch);
        $sealed=0;$winners=0;
        foreach ($this->bounded($this->within($q,'sealed_at',$from,$until),['winner_count']) as $row) {
            $count=(int)$row->winner_count;if ($count<0 || $count>100) throw new ContextDenied();$sealed++;$winners+=$count;
        }
        return ['native_sealed'=>$sealed,'winner_records'=>$winners];
    }

    private function coupons(string $tenant,?string $branch,string $from,string $until): array
    {
        $q=DB::table('dea_native_coupons')->where('tenant_id',$tenant);
        if ($branch!==null) $q->where('branch_id',$branch);
        $counts=[];
        foreach ($this->bounded($this->within($q,'issued_at',$from,$until),['currency','amount_minor']) as $row) {
            $currency=$this->currency($row->currency);$amount=$this->amount($row->amount_minor);
            $counts[$currency]??=['issued'=>0,'issued_minor'=>0];$counts[$currency]['issued']++;$counts[$currency]['issued_minor']+=$amount;
        }
        ksort($counts);$out=[];
        foreach ($counts as $currency=>$v) $out[]=['currency'=>$currency]+$v;
        return $out;
    }

    private function receipts(string $tenant,?string $branch,string $from,string $until): array
    {
        $q=DB::table('dea_native_receipts as r')->join('dea_native_coupons as c',function($j){$j->on('c.tenant_id','=','r.tenant_id')->on('c.id','=','r.coupon_id')->on('c.branch_id','=','r.branch_id');})->where('r.tenant_id',$tenant);
        if ($branch!==null) $q->where('r.branch_id',$branch);
        $counts=[];
        foreach ($this->bounded($this->within($q,'r.redeemed_at',$from,$until),['r.currency','r.subtotal_minor','r.discount_minor','c.currency as coupon_currency','c.amount_minor as coupon_minor','c.issued_at','c.expires_at','r.redeemed_at']) as $row) {
            $currency=$this->currency($row->currency);$gross=$this->amount($row->subtotal_minor);$discount=$this->amount($row->discount_minor);
            if ($currency!==$row->coupon_currency || $gross<1 || $discount<1 || $discount>$gross || $discount>$this->amount($row->coupon_minor) || $row->redeemed_at<$row->issued_at || $row->redeemed_at>=$row->expires_at) throw new ContextDenied();
            $counts[$currency]??=['receipts'=>0,'gross_minor'=>0,'discount_minor'=>0,'net_minor'=>0];
            $counts[$currency]['receipts']++;$counts[$currency]['gross_minor']+=$gross;$counts[$currency]['discount_minor']+=$discount;$counts[$currency]['net_minor']+=$gross-$discount;
        }
        ksort($counts);$out=[];
        foreach ($counts as $currency=>$v) $out[]=['currency'=>$currency]+$v;
        return $out;
    }

    private function amount(mixed $value): int
    {
        if ((!is_int($value) && (!is_string($value)||!preg_match('/\A[0-9]{1,13}\z/D',$value))) || (int)$value<0 || (int)$value>1000000000000) throw new ContextDenied();
        return (int)$value;
    }

    private function currency(string $value): string
    {
        if (!preg_match('/\A[A-Z]{3}\z/D',$value)) throw new ContextDenied();
        return $value;
    }
}
