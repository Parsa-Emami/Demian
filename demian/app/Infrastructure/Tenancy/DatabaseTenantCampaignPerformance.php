<?php
declare(strict_types=1);
namespace App\Infrastructure\Tenancy;

use App\Application\Analytics\ObservedCampaignPerformance;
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

final readonly class DatabaseTenantCampaignPerformance
{
    public function __construct(private DatabaseFeatureEntitlements $entitlements,private TenantPermissionPolicy $policy,private DatabaseTenantConfiguration $configuration,private NativeSettlement $settlement,private Clock $clock) {}

    public function snapshot(string $host,#[SensitiveParameter] string $token,int $days): array
    {
        if (!app()->environment('testing') || config('dea-campaigns.fixture_enabled')!==true || config('dea-analytics.fixture_enabled')!==true || !LegacyHostBoundary::enabled() || !in_array($days,[7,30,90],true)) throw new ContextDenied();
        return $this->entitlements->protect($host,$token,FeatureEntitlement::ReportsRead,function(ResolvedTenant $actor) use ($days): array {
            $this->policy->tenant($actor,$actor->tenantId,Permission::TenantRead);
            $profile=$this->configuration->forAuthorizedTenant($actor);$now=$this->clock->now();
            $current=new TenantAnalyticsWindow($days,$profile->timezone,$now);
            $previous=new TenantAnalyticsWindow($days,$profile->timezone,$current->from);
            $evidence=$this->settlement->campaignEvidence($actor,$previous->from,$current->from,$current->until);
            $metrics=$evidence['truncated']?null:ObservedCampaignPerformance::summarize($evidence['rows']);
            $report=['schema'=>1,'scope'=>'organization','days'=>$days,'locale'=>$profile->locale,'timezone'=>$profile->timezone,'configuration_revision'=>$profile->revision,'generated_at'=>TenantRows::stamp($now),
                'current_window'=>['from_utc'=>TenantRows::stamp($current->from),'until_exclusive_utc'=>TenantRows::stamp($current->until)],
                'previous_window'=>['from_utc'=>TenantRows::stamp($previous->from),'until_exclusive_utc'=>TenantRows::stamp($previous->until)],
                'status'=>$evidence['truncated']?'truncated':($metrics===[]?'no_observed_campaigns':'observed_partial'),'production_authorized'=>false,'currencies'=>$metrics,
                'unavailable'=>['customer_acquisition_count'=>null,'returning_customer_attribution'=>null,'incremental_revenue_minor'=>null,'actual_campaign_cost_minor'=>null,'actual_roi_percent'=>null,'profit_minor'=>null,'total_cafe_revenue_minor'=>null],
                'coverage'=>['source'=>'native-sealed-competition-and-coupon-receipts','legacy_included'=>false,'external_payment_verified'=>false,'refund_coverage'=>false,'pos_coverage'=>false,'cost_coverage'=>false,'causal_attribution'=>false,'historical_as_of_reconstruction'=>false,'minimum_group'=>ObservedRetention::MIN_GROUP,'campaign_limit'=>20,'truncated'=>$evidence['truncated']],
                'definitions'=>['campaign'=>'Native sealed ranked competition with fixed reward terms. Group by seal time, not individual receipt date.',
                    'cutoff'=>'Each period uses its own exclusive local midnight cutoff. Receipts at or after cutoff are not included; expiry at cutoff is expired. Current persisted evidence, not historical database snapshot.',
                    'maturity'=>'Mature campaign means its entire seven-day coupon validity interval ended by period cutoff. Descriptive comparison uses mature campaigns only; campaign count and mix may differ.',
                    'conversion'=>'Observed coupon redemption rate, not conversion of all cafe visitors. Operational coupon counts and committed budgets are visible to authorized organization roles.',
                    'value'=>'Gross subtotal minus discount on observed coupon receipts; not actual payment or total cafe sales. No cross-currency aggregation.',
                    'privacy'=>'Member counts, gross/net receipts and redemption ratios suppressed for small groups. Operational counts may reveal ratios; no anonymity or differencing guarantee.',
                    'roi'=>'Descriptive net receipt change is not causal uplift. Actual ROI, acquisition and profit require external payment, documented costs and attribution evidence.']];
            DB::table('dea_authorization_audit')->insert(['tenant_id'=>$actor->tenantId->value,'actor_staff_id'=>$actor->staffId->value,'actor_membership_id'=>$actor->membershipId->value,'actor_role'=>$actor->role->value,'permission'=>'analytics.campaign.read','resource_id'=>$actor->tenantId->value,'resource_revision'=>$actor->tenantRevision,'occurred_at'=>TenantRows::stamp($now)]);
            return $report;
        });
    }
}
