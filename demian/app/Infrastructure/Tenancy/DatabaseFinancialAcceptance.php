<?php
declare(strict_types=1);
namespace App\Infrastructure\Tenancy;

use App\Application\Tenancy\ContextDenied;
use Domain\Tenancy\Scope;
use Domain\Tenancy\TenantId;
use Domain\Tenancy\Subscription\FeatureEntitlement;
use Illuminate\Support\Facades\DB;

/** Read-only bounded fixture audit. No settlement, refunds, payment authorization or production certification. */
final readonly class DatabaseFinancialAcceptance
{
    private const LIMIT=10000;
    public function __construct(private DatabaseBillingLedger $ledger,private DatabaseInvoices $invoices,private DatabasePaymentIntents $payments,private DatabaseSubscriptionLifecycle $lifecycle) {}
    private function rows(TenantId $tenant,string $table,string $order)
    {
        $rows=DB::table($table)->where('tenant_id',$tenant->value)->orderBy($order)->limit(self::LIMIT+1)->get();
        if ($rows->count()>self::LIMIT) throw new ContextDenied();
        return $rows;
    }
    private function add(array &$totals,string $currency,string $key,int $amount): void
    {
        if (!in_array($currency,['EUR','GBP','USD','JPY','IRR'],true) || $amount<0) throw new ContextDenied();
        $old=$totals[$currency][$key]??0;
        if ($old>PHP_INT_MAX-$amount) throw new ContextDenied();
        $totals[$currency][$key]=$old+$amount;
    }
    private function same(int $left,int $right): void
    {
        if ($left!==$right) throw new ContextDenied();
    }
    public function inspect(Scope $scope,TenantId $tenant): array
    {
        $scope->requireTenant($tenant);
        if (!app()->environment('testing') || config('demian-subscriptions.financial_acceptance_fixture_enabled')!==true) throw new ContextDenied();
        return DB::transaction(function() use ($scope,$tenant): array {
            if (!DB::table('dea_tenants')->where('id',$tenant->value)->where('state','active')->lockForUpdate()->first() ||
                DB::table('dea_legacy_migrations')->where('tenant_id',$tenant->value)->exists()) throw new ContextDenied();
            $totals=[];$buckets=[];$journalMap=[];$invoiceMap=[];$intentMap=[];$eventMap=[];$seenLines=[];$issues=[];
            $usage=$this->rows($tenant,'dea_usage_events','event_id');
            foreach ($this->rows($tenant,'dea_usage_buckets','assignment_revision') as $b) {
                $key=$b->assignment_revision.':'.$b->period_index.':'.$b->feature;
                if (isset($buckets[$key])) throw new ContextDenied();
                $x=$this->ledger->reconcile($scope,$tenant,(int)$b->assignment_revision,(int)$b->period_index,FeatureEntitlement::from($b->feature));
                $buckets[$key]=true;
                foreach (['gross_minor','reversed_minor','net_minor','posted_events','unposted_events','event_count'] as $k) $this->add($totals,$x['currency'],$k,$x[$k]);
            }
            foreach ($usage as $e) if (!isset($buckets[$e->assignment_revision.':'.$e->period_index.':'.$e->feature])) throw new ContextDenied();
            $this->same($usage->count(),array_sum(array_column($totals,'event_count')));
            $journalTotals=[];
            foreach ($this->rows($tenant,'dea_ledger_journals','id') as $row) {
                $j=$this->ledger->read($scope,$tenant,$row->id);
                if (!$j) throw new ContextDenied();
                $journalMap[$j['id']]=$j;
                $this->add($journalTotals,$j['currency'],$j['kind']==='reversal'?'reversed_minor':'gross_minor',$j['amount_minor']);
                foreach ($j['lines'] as $line) $this->add($journalTotals,$j['currency'],$line['side'].'_minor',$line['amount_minor']);
            }
            $this->same(count($journalMap)*2,$this->rows($tenant,'dea_ledger_lines','journal_id')->count());
            foreach (array_unique(array_merge(array_keys($totals),array_keys($journalTotals))) as $c) {
                foreach (['gross_minor','reversed_minor'] as $k) $this->same($totals[$c][$k]??0,$journalTotals[$c][$k]??0);
                $this->same($journalTotals[$c]['debit_minor']??0,$journalTotals[$c]['credit_minor']??0);
                foreach (['debit_minor','credit_minor'] as $k) $this->add($totals,$c,$k,$journalTotals[$c][$k]??0);
            }
            $number=0;
            foreach ($this->rows($tenant,'dea_invoices','number') as $row) {
                $d=$this->invoices->read($scope,$tenant,$row->id);
                if (!$d || $d['number']!==++$number) throw new ContextDenied();
                $invoiceMap[$d['id']]=$d;$kind=$d['kind']==='invoice'?'invoiced':'credited';
                foreach (['net_minor','tax_minor','total_minor'] as $k) $this->add($totals,$d['currency'],$kind.'_'.$k,$d[$k]);
                foreach ($d['lines'] as $line) {
                    $id=$line['journal_id'];
                    if (!isset($journalMap[$id]) || isset($seenLines[$id])) throw new ContextDenied();
                    $seenLines[$id]=true;
                }
                if ($kind==='invoiced') {
                    $x=$this->invoices->reconcile($scope,$tenant,$d['id']);
                    if ($x['status']==='correction_required') $issues['invoice_correction_required']=true;
                }
            }
            $seq=DB::table('dea_invoice_sequences')->where('tenant_id',$tenant->value)->first();
            $this->same($number,$seq?(int)$seq->last_number:0);
            $this->same(count($seenLines),$this->rows($tenant,'dea_invoice_lines','invoice_id')->count());
            foreach ($journalMap as $id=>$j) if (!isset($seenLines[$id])) {
                $this->add($totals,$j['currency'],$j['kind']==='reversal'?'uninvoiced_reversal_minor':'uninvoiced_charge_minor',$j['amount_minor']);
                $issues['uninvoiced_journal']=true;
            }
            foreach ($totals as $c=>$v) {
                if (($v['unposted_events']??0)>0) $issues['unposted_usage']=true;
                $this->same($v['gross_minor']??0,($v['invoiced_net_minor']??0)+($v['uninvoiced_charge_minor']??0));
                $this->same($v['reversed_minor']??0,($v['credited_net_minor']??0)+($v['uninvoiced_reversal_minor']??0));
            }
            $seenInvoices=[];
            foreach ($this->rows($tenant,'dea_payment_intents','id') as $row) {
                $p=$this->payments->read($scope,$tenant,$row->id);
                $d=$invoiceMap[$row->invoice_id]??null;
                if (!$p || !$d || $d['kind']!=='invoice' || isset($seenInvoices[$d['id']]) || !hash_equals($row->invoice_digest,$d['document_digest']) ||
                    $p['amount_minor']!==$d['total_minor'] || $p['currency']!==$d['currency'] || $p['settled']!==false) throw new ContextDenied();
                $seenInvoices[$d['id']]=true;$intentMap[$p['id']]=$p;
                $this->add($totals,$p['currency'],'intent_'.$p['state'].'_minor',$p['amount_minor']);
                // An accepted fixture intent on a credited invoice is historical, not proof of a refund.
                if ($p['state']==='accepted' && $this->invoices->reconcile($scope,$tenant,$d['id'])['status']!=='finalized') $issues['accepted_intent_requires_refund_reconciliation']=true;
                if (in_array($p['state'],['unknown','quarantined'],true)) $issues['unresolved_payment_intent']=true;
                if ($p['state']==='accepted') $issues['sandbox_acceptance_not_settlement']=true;
            }
            $streams=[];
            foreach ($this->rows($tenant,'dea_payment_webhook_events','sequence') as $e) {
                $p=$intentMap[$e->intent_id]??null;
                if (!$p || $p['provider']!=='sandbox' || !preg_match('/\Aevt_[0-9a-f]{32}\z/D',$e->event_id) ||
                    !preg_match('/\A[0-9a-f]{64}\z/D',$e->payload_digest) || !preg_match('/\A[0-9a-f]{64}\z/D',$e->reference_digest) ||
                    (int)$e->sequence<1 || !in_array($e->outcome,['accepted','rejected'],true) || !in_array($e->disposition,['queued','stale'],true)) throw new ContextDenied();
                TenantRows::parseTimestamp($e->received_at);
                if ($p['reference_digest']!==null && ($p['reference_digest']!==$e->reference_digest || $p['state']!==$e->outcome)) throw new ContextDenied();
                $stream=$streams[$e->intent_id]??['reference'=>$e->reference_digest,'outcome'=>$e->outcome,'max_queued'=>0,'max_stale'=>0];
                if ($stream['reference']!==$e->reference_digest || $stream['outcome']!==$e->outcome) throw new ContextDenied();
                $key=$e->disposition==='queued'?'max_queued':'max_stale';$stream[$key]=max($stream[$key],(int)$e->sequence);$streams[$e->intent_id]=$stream;
                $eventMap[$e->event_id]=$e->disposition;
            }
            foreach ($streams as $s) if ($s['max_queued']<1 || $s['max_stale']>=$s['max_queued']) throw new ContextDenied();
            $outbox=$this->rows($tenant,'dea_payment_webhook_outbox','event_id');
            foreach ($outbox as $o) {
                if (($eventMap[$o->event_id]??null)!=='queued' || $o->state!=='pending') throw new ContextDenied();
                TenantRows::parseTimestamp($o->created_at);
            }
            $this->same($outbox->count(),count(array_filter($eventMap,fn($x)=>$x==='queued')));
            if ($outbox->count()>0) $issues['webhook_dispatch_pending']=true;
            $life=$this->lifecycle->read($scope,$tenant);
            if ($life!==null && ($life['settled']!==false || $life['production_authorized']!==false)) throw new ContextDenied();
            if ($life!==null) $issues['subscription_payment_not_certified']=true;
            ksort($totals);foreach ($totals as &$v) ksort($v);unset($v);ksort($issues);
            return ['schema'=>1,'tenant_id'=>$tenant->value,'currency_totals'=>$totals,'journal_count'=>count($journalMap),'invoice_count'=>$number,'intent_count'=>count($intentMap),
                'webhook_count'=>count($eventMap),'outbox_pending'=>$outbox->count(),'lifecycle_revision'=>$life['revision']??null,'open_items'=>array_keys($issues),
                'integrity_passed'=>true,'settled_minor'=>null,'external_provider_verified'=>false,'independent_review'=>false,'production_authorized'=>false,'phase_accepted'=>false];
        },3);
    }
}
