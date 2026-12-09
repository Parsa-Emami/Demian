<?php
declare(strict_types=1);
namespace App\Infrastructure\Tenancy;

use App\Application\Analytics\ObservedCohorts;
use App\Application\Analytics\ObservedRetention;
use App\Application\Analytics\TenantAnalyticsWindow;
use App\Application\Tenancy\ContextDenied;
use App\Application\Tenancy\Permission;
use App\Application\Tenancy\ResolvedTenant;
use App\Application\Tenancy\TenantPermissionPolicy;
use Domain\Shared\Clock;
use Domain\Tenancy\Analytics\EventV1;
use Domain\Tenancy\Subscription\FeatureEntitlement;
use Illuminate\Support\Facades\DB;
use SensitiveParameter;

final readonly class DatabaseTenantCohorts
{
    public function __construct(private DatabaseFeatureEntitlements $entitlements,private TenantPermissionPolicy $policy,private DatabaseTenantConfiguration $configuration,private DatabaseAnalyticsEvents $events,private Clock $clock) {}

    public function snapshot(string $host,#[SensitiveParameter] string $token,int $days,string $period,string $basis,string $game): array
    {
        if (!app()->environment('testing') || config('dea-cohorts.fixture_enabled')!==true || config('dea-retention.fixture_enabled')!==true || config('dea-analytics.fixture_enabled')!==true || !LegacyHostBoundary::enabled() || !in_array($days,[7,30,90],true) || !in_array($period,ObservedCohorts::PERIODS,true) || !in_array($basis,ObservedCohorts::BASES,true) || ($game!=='all' && (!in_array($game,EventV1::GAMES,true) || $basis!=='first-play'))) throw new ContextDenied();
        return $this->entitlements->protect($host,$token,FeatureEntitlement::ReportsRead,function(ResolvedTenant $actor) use ($days,$period,$basis,$game): array {
            $this->policy->tenant($actor,$actor->tenantId,Permission::TenantRead);
            $profile=$this->configuration->forAuthorizedTenant($actor);$now=$this->clock->now();
            $window=new TenantAnalyticsWindow($days,$profile->timezone,$now);
            $evidence=$this->events->retentionEvidence($actor->scope(),$actor->tenantId,$actor->tenantRevision,$window->until);
            $status=$evidence['truncated']?'truncated':($evidence['first_observed_at']===null || $evidence['first_observed_at']>=TenantRows::stamp($window->until)?'unobserved':'observed_partial');
            $matrix=$status==='observed_partial'?ObservedCohorts::summarize($evidence['rows'],$window->until,$profile->timezone,$days,$period,$basis,$game==='all'?null:$game):null;
            $result=['schema'=>1,'scope'=>'organization','days'=>$days,'period'=>$period,'basis'=>$basis,'game'=>$game,'locale'=>$profile->locale,'timezone'=>$profile->timezone,'configuration_revision'=>$profile->revision,'from_utc'=>TenantRows::stamp($window->from),'until_exclusive_utc'=>TenantRows::stamp($window->until),'generated_at'=>TenantRows::stamp($now),'status'=>$status,'production_authorized'=>false,'matrix'=>$matrix,
                'coverage'=>['source'=>'native-event-v1','continuous_capture_verified'=>false,'left_censored_first_activity'=>true,'partial_boundary_day_possible'=>true,'historical_backfill'=>false,'first_observed_local_day'=>$evidence['first_observed_at']===null?null:TenantRows::parseTimestamp($evidence['first_observed_at'])->setTimezone(new \DateTimeZone($profile->timezone))->format('Y-m-d'),'retained_after_utc'=>$evidence['retained_after'],'purged_through_utc'=>$evidence['purged_through'],'truncated'=>$evidence['truncated'],'legacy_included'=>false,'offline_included'=>false,'branch_attribution'=>false,'minimum_group'=>ObservedRetention::MIN_GROUP],
                'definitions'=>['membership'=>'Distinct observed tenant memberships, not unique people. First play means first retained verified completion; profile means observed profile creation, not acquisition channel.',
                    'return'=>'Exact local calendar day after each membership anchor. First-play game filter applies to anchor and return. Profile cohorts use any verified native game.',
                    'maturity'=>'A cell is mature only when even the last possible anchor day in its clipped period has a complete target day. Weeks start Monday; months are Gregorian.',
                    'privacy'=>'Fixed calendar rows; groups below five and rates with small return or nonreturn cells suppressed. Not formal anonymity or protection from all differencing. Null is not zero.',
                    'coverage'=>'Partial observed evidence only. Missing observations are not proof of inactivity; no lifetime or causal inference.']];
            DB::table('dea_authorization_audit')->insert(['tenant_id'=>$actor->tenantId->value,'actor_staff_id'=>$actor->staffId->value,'actor_membership_id'=>$actor->membershipId->value,'actor_role'=>$actor->role->value,'permission'=>'analytics.cohort.read','resource_id'=>$actor->tenantId->value,'resource_revision'=>$actor->tenantRevision,'occurred_at'=>TenantRows::stamp($now)]);
            return $result;
        });
    }
}
