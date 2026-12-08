<?php
declare(strict_types=1);
namespace App\Infrastructure\Tenancy;

use App\Application\Analytics\ObservedCustomerValue;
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

final readonly class DatabaseTenantCustomerValue
{
    public function __construct(private DatabaseFeatureEntitlements $entitlements,private TenantPermissionPolicy $policy,private DatabaseTenantConfiguration $configuration,private NativeSettlement $settlement,private Clock $clock) {}

    public function snapshot(string $host,#[SensitiveParameter] string $token,int $days): array
    {
        if (!app()->environment('testing') || config('dea-customer-value.fixture_enabled')!==true || config('dea-analytics.fixture_enabled')!==true || !LegacyHostBoundary::enabled() || !in_array($days,[7,30,90],true)) throw new ContextDenied();
        return $this->entitlements->protect($host,$token,FeatureEntitlement::ReportsRead,function(ResolvedTenant $actor) use ($days): array {
            $this->policy->tenant($actor,$actor->tenantId,Permission::TenantRead);
            $profile=$this->configuration->forAuthorizedTenant($actor);$now=$this->clock->now();
            $window=new TenantAnalyticsWindow($days,$profile->timezone,$now);
            $evidence=$this->settlement->customerValueEvidence($actor,$window->from,$window->until);
            $metrics=$evidence['truncated']?null:ObservedCustomerValue::summarize($evidence['rows']);
            $result=['schema'=>1,'scope'=>'organization','days'=>$days,'locale'=>$profile->locale,'timezone'=>$profile->timezone,'configuration_revision'=>$profile->revision,
                'from_utc'=>TenantRows::stamp($window->from),'until_exclusive_utc'=>TenantRows::stamp($window->until),'generated_at'=>TenantRows::stamp($now),
                'status'=>$evidence['truncated']?'truncated':($metrics===[]?'unavailable_or_suppressed':'observed_partial'),'production_authorized'=>false,'currencies'=>$metrics,
                'unavailable'=>['customer_lifetime_value_minor'=>null,'customer_acquisition_cost_minor'=>null,'clv_cac_ratio'=>null,'profit_minor'=>null,'total_cafe_revenue_minor'=>null,'incremental_revenue_minor'=>null],
                'coverage'=>['source'=>'native-coupon-receipts','receipt_coupon_seal_validation'=>!$evidence['truncated'],'external_payment_verified'=>false,'pos_coverage'=>false,'refund_coverage'=>false,'cost_coverage'=>false,'acquisition_attribution'=>false,'lifetime_coverage'=>false,'legacy_included'=>false,'minimum_group'=>ObservedRetention::MIN_GROUP,'truncated'=>$evidence['truncated'],'receipt_limit'=>ObservedCustomerValue::MAX_RECEIPTS,'competition_limit'=>20],
                'definitions'=>['value'=>'Observed net coupon-associated receipt subtotal minus discount in the selected complete local calendar window; not payment received, total revenue, profit or forecast CLV.',
                    'population'=>'Distinct redeeming tenant memberships per currency, not all customers or unique people. No cross-currency addition or conversion.',
                    'repeat'=>'At least two distinct coupon receipts in the selected window; not verified repeat purchases across the whole cafe.',
                    'averages'=>'Integer minor units rounded half up, ratios rounded to two decimals. Discount is a receipt reduction, not independently verified acquisition cost.',
                    'privacy'=>'Currency groups below five suppressed; repeat/single segments both hidden unless both reach five. No individual export. Basic suppression, not anonymity.',
                    'limits'=>'No future projections without documented costs, payment/refund coverage and defensible lifetime assumptions. Historical records with incompatible rules or tenant revision fail closed.']];
            DB::table('dea_authorization_audit')->insert(['tenant_id'=>$actor->tenantId->value,'actor_staff_id'=>$actor->staffId->value,'actor_membership_id'=>$actor->membershipId->value,'actor_role'=>$actor->role->value,'permission'=>'analytics.customer-value.read','resource_id'=>$actor->tenantId->value,'resource_revision'=>$actor->tenantRevision,'occurred_at'=>TenantRows::stamp($now)]);
            return $result;
        });
    }
}
