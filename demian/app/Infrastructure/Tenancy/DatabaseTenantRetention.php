<?php
declare(strict_types=1);
namespace App\Infrastructure\Tenancy;

use App\Application\Analytics\ObservedRetention;
use App\Application\Analytics\TenantAnalyticsWindow;
use App\Application\Tenancy\ContextDenied;
use App\Application\Tenancy\Permission;
use App\Application\Tenancy\ResolvedTenant;
use App\Application\Tenancy\TenantPermissionPolicy;
use Domain\Shared\Clock;
use Domain\Tenancy\Subscription\FeatureEntitlement;
use Illuminate\Support\Facades\DB;
use SensitiveParameter;

final readonly class DatabaseTenantRetention
{
    public function __construct(private DatabaseFeatureEntitlements $entitlements,private TenantPermissionPolicy $policy,private DatabaseTenantConfiguration $configuration,private DatabaseAnalyticsEvents $events,private Clock $clock) {}

    public function snapshot(string $host,#[SensitiveParameter] string $token,int $days): array
    {
        if (!app()->environment('testing') || config('dea-retention.fixture_enabled')!==true || config('dea-analytics.fixture_enabled')!==true || !LegacyHostBoundary::enabled() || !in_array($days,[7,30,90],true)) throw new ContextDenied();
        return $this->entitlements->protect($host,$token,FeatureEntitlement::ReportsRead,function(ResolvedTenant $actor) use ($days): array {
            $this->policy->tenant($actor,$actor->tenantId,Permission::TenantRead);
            $profile=$this->configuration->forAuthorizedTenant($actor);$now=$this->clock->now();
            $window=new TenantAnalyticsWindow($days,$profile->timezone,$now);
            $evidence=$this->events->retentionEvidence($actor->scope(),$actor->tenantId,$actor->tenantRevision,$window->until);
            $status=$evidence['truncated']?'truncated':($evidence['first_observed_at']===null?'unobserved':'observed_partial');
            $metrics=$status==='observed_partial'?ObservedRetention::summarize($evidence['rows'],$window->until,$profile->timezone,$days):null;
            $result=['schema'=>1,'scope'=>'organization','days'=>$days,'locale'=>$profile->locale,'timezone'=>$profile->timezone,'configuration_revision'=>$profile->revision,
                'from_utc'=>TenantRows::stamp($window->from),'until_exclusive_utc'=>TenantRows::stamp($window->until),'generated_at'=>TenantRows::stamp($now),
                'status'=>$status,'production_authorized'=>false,'metrics'=>$metrics,
                'coverage'=>['source'=>'native-event-v1','continuous_capture_verified'=>false,'left_censored_first_activity'=>true,'partial_boundary_day_possible'=>true,'historical_backfill'=>false,'first_observed_at'=>$evidence['first_observed_at'],'retained_after_utc'=>$evidence['retained_after'],'purged_through_utc'=>$evidence['purged_through'],'truncated'=>$evidence['truncated'],'legacy_included'=>false,'offline_included'=>false,'branch_attribution'=>false,'minimum_group'=>ObservedRetention::MIN_GROUP],
                'definitions'=>['activity'=>'Distinct tenant memberships with observed ranked or practice verified-completion events on complete tenant-local calendar days. Not unique people.',
                    'retention'=>'Exact day return after first observed verified activity in retained evidence, not lifetime first play. Only matured horizons; capture gaps may bias estimates.',
                    'activation'=>'Observed profile creation and verified activity on profile day or following six calendar days; only matured profiles.',
                    'repeat'=>'At least two distinct active days in selected window. Returning means observed activity before selected window and within it.',
                    'active_windows'=>'DAU, WAU and MAU use last 1, 7 and 30 complete days independently of selected window.',
                    'privacy'=>'Counts below five and ratios with small numerator or complement are suppressed. No formal anonymity or differential privacy. Null is not zero.']];
            DB::table('dea_authorization_audit')->insert(['tenant_id'=>$actor->tenantId->value,'actor_staff_id'=>$actor->staffId->value,'actor_membership_id'=>$actor->membershipId->value,'actor_role'=>$actor->role->value,'permission'=>'analytics.retention.read','resource_id'=>$actor->tenantId->value,'resource_revision'=>$actor->tenantRevision,'occurred_at'=>TenantRows::stamp($now)]);
            return $result;
        });
    }
}
