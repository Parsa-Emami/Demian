<?php
declare(strict_types=1);
namespace App\Infrastructure\Tenancy;

use App\Application\Tenancy\ContextDenied;
use App\Application\Tenancy\StaffSessionService;
use Domain\Tenancy\Staff\StaffRole;
use Domain\Tenancy\Subscription\FeatureEntitlement;
use Illuminate\Support\Facades\DB;
use SensitiveParameter;

/** Disposable certification only. No public route, billing activation or data repair. */
final readonly class OperationalCertification
{
    private const LIMIT=1000;
    public function __construct(private StaffSessionService $sessions,private DatabaseBillingLedger $ledger,private DatabaseInvoices $invoices,private NativeSettlement $settlement) {}

    private function add(array &$totals,string $currency,string $field,int $amount): void
    {
        if (!preg_match('/\A[A-Z]{3}\z/D',$currency) || $amount<0) throw new ContextDenied();
        $totals[$currency][$field]=LegacySourceInventory::add($totals[$currency][$field]??'0',(string)$amount);
    }
    private function rows(string $table,string $tenant,string $order): \Illuminate\Support\Collection
    {
        $rows=DB::table($table)->where('tenant_id',$tenant)->orderBy($order)->limit(self::LIMIT+1)->get();
        if ($rows->count()>self::LIMIT) throw new ContextDenied();
        return $rows;
    }
    /** Cross-check the full tenant population, not just children reached by reconciliation. */
    private function requireCoverage(string $table,string $tenant,int $expected): void
    {
        $query=DB::table($table)->where('tenant_id',$tenant);
        if ($expected<0 || $expected>self::LIMIT || $query->count()!==$expected) throw new ContextDenied();
    }
    public function inspect(string $host,#[SensitiveParameter] string $token): array
    {
        if (!app()->environment('testing') || config('dea-operational-certification.fixture_enabled')!==true || !LegacyHostBoundary::enabled()) throw new ContextDenied();
        return DB::transaction(function() use ($host,$token): array {
            $actor=$this->sessions->authenticate($host,$token);
            if ($actor->role!==StaffRole::OrganizationOwner || $actor->branchId!==null) throw new ContextDenied();
            $tenant=$actor->tenantId;$id=$tenant->value;$scope=$actor->scope();
            $parent=DB::table('dea_tenants')->where('id',$id)->where('state','active')->lockForUpdate()->first();
            if (!$parent || (int)$parent->revision!==$actor->tenantRevision || DB::table('dea_legacy_migrations')->where('tenant_id',$id)->exists()) throw new ContextDenied();
            $usage=[];$ledger=[];$invoice=[];$rewards=[];$pending=0;$unbilled=0;$corrections=0;
            $buckets=$this->rows('dea_usage_buckets',$id,'assignment_revision');
            $journals=$this->rows('dea_ledger_journals',$id,'id');
            $documents=$this->rows('dea_invoices',$id,'number');
            $seals=$this->rows('dea_native_seals',$id,'competition_id');
            $knownJournals=[];$linked=[];$eventCount=0;$invoiceLineCount=0;$winnerCount=0;$receiptCount=0;
            foreach ($buckets as $b) {
                $v=$this->ledger->reconcile($scope,$tenant,(int)$b->assignment_revision,(int)$b->period_index,FeatureEntitlement::from($b->feature));
                if ($v['gross_minor']!==$v['reversed_minor']+$v['net_minor'] || $v['event_count']!==$v['posted_events']+$v['unposted_events']) throw new ContextDenied();
                foreach (['gross_minor','reversed_minor','net_minor'] as $field) $this->add($usage,$v['currency'],$field,$v[$field]);
                $pending+=$v['unposted_events'];$eventCount+=$v['event_count'];
            }
            $this->requireCoverage('dea_usage_events',$id,$eventCount);
            foreach ($journals as $j) {
                $v=$this->ledger->read($scope,$tenant,$j->id);
                if (!$v) throw new ContextDenied();
                $knownJournals[$j->id]=$v;
                $this->add($ledger,$v['currency'],$v['kind']==='usage_charge'?'gross_minor':'reversed_minor',$v['amount_minor']);
            }
            $this->requireCoverage('dea_ledger_lines',$id,2*$journals->count());
            foreach (array_unique(array_merge(array_keys($usage),array_keys($ledger))) as $currency) {
                foreach (['gross_minor','reversed_minor'] as $field) if (($usage[$currency][$field]??'0')!==($ledger[$currency][$field]??'0')) throw new ContextDenied();
            }
            foreach ($documents as $i=>$row) {
                $doc=$this->invoices->read($scope,$tenant,$row->id);
                if (!$doc || $doc['number']!==$i+1) throw new ContextDenied();
                foreach ($doc['lines'] as $line) {
                    $j=$knownJournals[$line['journal_id']]??null;
                    if (!$j || isset($linked[$j['id']]) || $j['currency']!==$doc['currency']) throw new ContextDenied();
                    $linked[$j['id']]=true;$invoiceLineCount++;
                }
                $prefix=$doc['kind']==='invoice'?'issued_':'credited_';
                foreach (['net_minor','tax_minor','total_minor'] as $field) $this->add($invoice,$doc['currency'],$prefix.$field,$doc[$field]);
                if ($doc['kind']==='invoice') {
                    $recon=$this->invoices->reconcile($scope,$tenant,$doc['id']);
                    $corrections+=$recon['uncredited_reversals'];
                }
            }
            $this->requireCoverage('dea_invoice_lines',$id,$invoiceLineCount);
            $sequence=DB::table('dea_invoice_sequences')->where('tenant_id',$id)->value('last_number');
            if ((int)($sequence??0)!==$documents->count()) throw new ContextDenied();
            foreach ($knownJournals as $j) if (!isset($linked[$j['id']])) $unbilled++;
            foreach ($seals as $seal) {
                $v=$this->settlement->reconcile($host,$token,$seal->competition_id);
                if ($v['issued_minor']>$v['budget_minor'] || $v['issued_minor']!==$v['redeemed_minor']+$v['expired_minor']+$v['outstanding_minor']) throw new ContextDenied();
                $winnerCount+=$v['winner_count'];$receiptCount+=$v['receipt_count'];
                foreach (['budget_minor','issued_minor','redeemed_minor','expired_minor','outstanding_minor'] as $field) $this->add($rewards,$seal->currency,$field,$v[$field]);
            }
            $sealedCalendars=DB::table('dea_native_calendars as n')
                ->join('dea_competitions as c',function($join){$join->on('n.tenant_id','=','c.tenant_id')->on('n.competition_id','=','c.id');})
                ->where('n.tenant_id',$id)->where('c.state','sealed')->count();
            if ($sealedCalendars!==$seals->count()) throw new ContextDenied();
            $this->requireCoverage('dea_native_winners',$id,$winnerCount);
            $this->requireCoverage('dea_native_coupons',$id,$winnerCount);
            $this->requireCoverage('dea_native_receipts',$id,$receiptCount);
            foreach (['usage','invoice','rewards'] as $key) ksort($$key);
            return ['schema'=>1,'status'=>'reconciled_fixture','usage_by_currency'=>$usage,'invoices_by_currency'=>$invoice,'rewards_by_currency'=>$rewards,
                'counts'=>['buckets'=>$buckets->count(),'journals'=>$journals->count(),'documents'=>$documents->count(),'seals'=>$seals->count()],
                'coverage'=>['usage_events'=>$eventCount,'ledger_lines'=>2*$journals->count(),'invoice_lines'=>$invoiceLineCount,'sealed_calendars'=>$seals->count(),'winners'=>$winnerCount,'coupons'=>$winnerCount,'receipts'=>$receiptCount],
                'financial_items_closed'=>$pending===0 && $unbilled===0 && $corrections===0,
                'open_items'=>['unposted_usage_events'=>$pending,'unlinked_journals'=>$unbilled,'uncredited_reversals'=>$corrections],
                'production_authorized'=>false,'independent_review'=>false];
        },3);
    }
}
