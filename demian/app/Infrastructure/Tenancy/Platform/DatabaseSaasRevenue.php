<?php
declare(strict_types=1);
namespace App\Infrastructure\Tenancy\Platform;

use App\Application\Analytics\ObservedSaasRevenue;
use App\Application\Analytics\TenantAnalyticsWindow;
use App\Application\Tenancy\Platform\PlatformDenied;
use App\Infrastructure\Tenancy\DatabaseBillingLedger;
use App\Infrastructure\Tenancy\DatabaseCommercialPlans;
use App\Infrastructure\Tenancy\DatabaseFinancialAcceptance;
use App\Infrastructure\Tenancy\DatabaseInvoices;
use App\Infrastructure\Tenancy\DatabaseSubscriptions;
use App\Infrastructure\Tenancy\TenantRows;
use Domain\Shared\Clock;
use Domain\Tenancy\Scope;
use Domain\Tenancy\TenantId;
use Illuminate\Support\Facades\DB;

final readonly class DatabaseSaasRevenue
{
    public function __construct(private DatabaseFinancialAcceptance $audit,private DatabaseBillingLedger $ledger,private DatabaseInvoices $invoices,private DatabaseCommercialPlans $plans,private DatabaseSubscriptions $subscriptions,private Clock $clock) {}

    private function limit(string $tenant): bool
    {
        foreach (['dea_usage_events','dea_usage_buckets','dea_ledger_journals','dea_ledger_lines','dea_invoices','dea_invoice_lines','dea_payment_intents','dea_payment_webhook_events','dea_payment_webhook_outbox','dea_subscription_lifecycle_commands'] as $table) {
            if (DB::table($table)->where('tenant_id',$tenant)->limit(ObservedSaasRevenue::MAX_RECORDS+1)->get(['tenant_id'])->count()>ObservedSaasRevenue::MAX_RECORDS) return false;
        }
        return true;
    }

    public function inspect(Scope $platform,int $days): array
    {
        $platform->requirePlatform();
        if (!app()->environment('testing') || config('dea-saas-revenue.fixture_enabled')!==true || DB::transactionLevel()<1 || !in_array($days,[7,30,90],true)) throw new PlatformDenied();
        $now=$this->clock->now();$current=new TenantAnalyticsWindow($days,'UTC',$now);$previous=new TenantAnalyticsWindow($days,'UTC',$current->from);
        $tenants=DB::table('dea_tenants as t')->where('t.state','active')->whereNotExists(function($q){$q->selectRaw('1')->from('dea_legacy_migrations as m')->whereColumn('m.tenant_id','t.id');})->orderBy('t.id')->limit(ObservedSaasRevenue::MAX_ACCOUNTS+1)->lockForUpdate()->get(['t.id']);
        $truncated=$tenants->count()>ObservedSaasRevenue::MAX_ACCOUNTS;$accounts=[];
        $start=TenantRows::stamp($previous->from);$split=TenantRows::stamp($current->from);$end=TenantRows::stamp($current->until);$stamp=TenantRows::stamp($now);
        if (!$truncated) foreach ($tenants as $row) {
            $id=new TenantId($row->id);$scope=Scope::tenant($id);
            if (!$this->limit($id->value)) {$truncated=true;break;}
            $sub=$this->subscriptions->read($scope,$id);$assignment=$this->plans->read($scope,$id);
            $a=['account'=>$id->value,'state'=>$sub['effective_state']??'unconfigured','plan'=>$assignment['terms']??null,'current'=>[],'previous'=>[]];
            if ($sub && ($sub['changed_at']>$stamp || $sub['created_at']>$stamp)) throw new PlatformDenied();
            if ($assignment && (!$sub || $assignment['subscription_revision']>$sub['revision'] || $assignment['assigned_at']>$stamp)) throw new PlatformDenied();
            if (!$sub || !$assignment) {
                if ($assignment || ($sub && in_array($sub['effective_state'],['active','grace'],true))) throw new PlatformDenied();
                foreach (['dea_usage_events','dea_usage_buckets','dea_ledger_journals','dea_ledger_lines','dea_invoices','dea_invoice_lines','dea_payment_intents','dea_payment_webhook_events','dea_payment_webhook_outbox','dea_subscription_lifecycle_commands'] as $table) if (DB::table($table)->where('tenant_id',$id->value)->exists()) throw new PlatformDenied();
                $accounts[]=$a;continue;
            }
            $audit=$this->audit->inspect($scope,$id);
            if ($audit['integrity_passed']!==true || $audit['settled_minor']!==null || $audit['production_authorized']!==false) throw new PlatformDenied();
            foreach (DB::table('dea_ledger_journals')->where('tenant_id',$id->value)->orderBy('id')->get(['id']) as $j) {
                $v=$this->ledger->read($scope,$id,$j->id);
                if (!$v || TenantRows::parseTimestamp($v['posted_at'])>$now) throw new PlatformDenied();
                $at=$v['posted_at'];if ($at<$start || $at>=$end) continue;
                $period=$at<$split?'previous':'current';$c=$v['currency'];
                $a[$period][$c]??=ObservedSaasRevenue::emptyPeriod();
                $a[$period][$c][$v['kind']==='usage_charge'?'usage_charge_minor':'usage_reversal_minor']+=$v['amount_minor'];
                $a[$period][$c]['journal_count']++;
            }
            foreach (DB::table('dea_invoices')->where('tenant_id',$id->value)->orderBy('number')->get(['id']) as $d) {
                $v=$this->invoices->read($scope,$id,$d->id);
                if (!$v || TenantRows::parseTimestamp($v['finalized_at'])>$now) throw new PlatformDenied();
                $at=$v['finalized_at'];if ($at<$start || $at>=$end) continue;
                $period=$at<$split?'previous':'current';$c=$v['currency'];$kind=$v['kind']==='invoice'?'invoice':'credit';
                $a[$period][$c]??=ObservedSaasRevenue::emptyPeriod();
                foreach (['net_minor','tax_minor','total_minor'] as $field) $a[$period][$c][$kind.'_'.$field]+=$v[$field];
                $a[$period][$c][$kind.'_count']++;
            }
            $accounts[]=$a;
        }
        $metrics=$truncated?null:ObservedSaasRevenue::summarize($accounts);
        return ['schema'=>1,'scope'=>'platform','days'=>$days,'timezone'=>'UTC','generated_at'=>$stamp,'status'=>$truncated?'truncated':($metrics['currencies']===[]?'unavailable_or_suppressed':'observed_partial'),'production_authorized'=>false,
            'current_window'=>['from_utc'=>$split,'until_exclusive_utc'=>$end],'previous_window'=>['from_utc'=>$start,'until_exclusive_utc'=>$split],
            'metrics'=>$metrics,'unavailable'=>['mrr_minor'=>null,'arr_minor'=>null,'arpa_minor'=>null,'subscription_churn_percent'=>null,'revenue_churn_percent'=>null,'expansion_minor'=>null,'contraction_minor'=>null,'subscription_growth_percent'=>null,'cash_collected_minor'=>null,'recognized_revenue_minor'=>null],
            'coverage'=>['source'=>'validated-usage-ledger-and-invoice-documents','plan_value_source'=>'current-pinned-commercial-terms-not-ledger','active_nonlegacy_tenants_only'=>true,'historical_population_reconstructed'=>false,'recurring_base_fee_posted'=>false,'payment_settlement_verified'=>false,'pos_and_cafe_revenue_included'=>false,'minimum_contributing_accounts'=>ObservedSaasRevenue::MIN_ACCOUNTS,'tenant_limit'=>ObservedSaasRevenue::MAX_ACCOUNTS,'per_tenant_table_limit'=>ObservedSaasRevenue::MAX_RECORDS,'truncated'=>$truncated],
            'definitions'=>['ledger'=>'Posted usage charges minus reversals, grouped by journal posting time; a negative period is valid. Not cash or accounting recognition.',
                'documents'=>'Finalized invoice minus credit note grouped by document time, separately ex-tax and including tax. Not added to ledger revenue.',
                'plan_value'=>'Current effective active positive-price assigned plans only, month x12 or annual price, sum by currency then round monthly equivalent half up. No settlement or recurring billing evidence.',
                'comparison'=>'Descriptive posting change among currently active nonlegacy tenants, not historical SaaS growth or churn. Zero or negative base has no percent change.',
                'privacy'=>'No tenant identifiers, invoice profile or payment references; monetary cells require at least three contributing tenants for that source and period. Basic suppression only.']];
    }
}
