<?php
declare(strict_types=1);
namespace App\Infrastructure\Tenancy;

use App\Application\Tenancy\ContextDenied;
use Domain\Shared\Clock;
use Domain\Tenancy\Scope;
use Domain\Tenancy\TenantId;
use Domain\Tenancy\Subscription\InvoiceTotals;
use Domain\Tenancy\Subscription\FeatureEntitlement;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

final readonly class DatabaseInvoices
{
    public function __construct(private DatabaseBillingLedger $ledger,private Clock $clock) {}

    private function gate(): void
    {
        if (!app()->environment('testing') || config('demian-subscriptions.invoice_fixture_enabled')!==true || config('demian-subscriptions.ledger_fixture_enabled')!==true) throw new ContextDenied();
    }

    private function lock(TenantId $tenant): void
    {
        if (!DB::table('dea_tenants')->where('id',$tenant->value)->where('state','active')->lockForUpdate()->first()) throw new ContextDenied();
    }

    private function uuid(string $id): void
    {
        if (!preg_match('/\A[0-9a-f]{8}-[0-9a-f]{4}-[47][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\z/D',$id)) throw new ContextDenied();
    }

    private function digest(array $data): string
    {
        ksort($data);
        return hash('sha256',json_encode($data,JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE));
    }

    private function profile(array $row): array
    {
        $p=['tenant_id'=>$row['tenant_id'],'revision'=>(int)$row['revision'],'issuer_name'=>$row['issuer_name'],'customer_name'=>$row['customer_name'],'jurisdiction'=>$row['jurisdiction'],'tax_reference'=>$row['tax_reference'],'currency'=>$row['currency'],'tax_basis_points'=>(int)$row['tax_basis_points'],'published_at'=>$row['published_at']];
        foreach (['issuer_name','customer_name','tax_reference'] as $key) {
            $v=$p[$key];
            if (!is_string($v) || trim($v)!==$v || $v==='' || mb_strlen($v)>($key==='tax_reference'?80:160) || preg_match('/[\p{Cc}\p{Cf}]/u',$v)!==0) throw new ContextDenied();
        }
        if ($p['revision']<1 || !preg_match('/\A[A-Z]{2}\z/D',$p['jurisdiction'])) throw new ContextDenied();
        new InvoiceTotals($p['currency'],$p['tax_basis_points'],[1]);
        TenantRows::parseTimestamp($p['published_at']);
        $digest=$this->digest($p);
        if (isset($row['profile_digest']) && !hash_equals($row['profile_digest'],$digest)) throw new ContextDenied();
        return $p+['profile_digest'=>$digest];
    }

    public function publishProfile(Scope $platform,TenantId $tenant,int $expected,string $issuer,string $customer,string $jurisdiction,string $taxReference,string $currency,int $taxBasisPoints): array
    {
        $platform->requirePlatform();$this->gate();
        if ($expected<0 || $expected===PHP_INT_MAX) throw new ContextDenied();
        return DB::transaction(function () use ($tenant,$expected,$issuer,$customer,$jurisdiction,$taxReference,$currency,$taxBasisPoints): array {
            $this->lock($tenant);
            $latest=DB::table('dea_invoice_profiles')->where('tenant_id',$tenant->value)->orderByDesc('revision')->first();
            $at=TenantRows::stamp($this->clock->now());
            if (($latest?(int)$latest->revision:0)!==$expected || ($latest && $at<$latest->published_at)) throw new ContextDenied();
            if ($latest) $this->profile((array)$latest);
            $row=$this->profile(['tenant_id'=>$tenant->value,'revision'=>$expected+1,'issuer_name'=>$issuer,'customer_name'=>$customer,'jurisdiction'=>$jurisdiction,'tax_reference'=>$taxReference,'currency'=>$currency,'tax_basis_points'=>$taxBasisPoints,'published_at'=>$at]);
            DB::table('dea_invoice_profiles')->insert($row);
            return $row;
        },3);
    }

    private function journal(TenantId $tenant,string $id): array
    {
        $j=$this->ledger->read(Scope::tenant($tenant),$tenant,$id);
        if (!$j) throw new ContextDenied();
        return $j;
    }

    /** Validate each source bucket once before a financial mutation. */
    private function reconcileJournalSource(TenantId $tenant,array $journal,array &$seen): void
    {
        $event=DB::table('dea_usage_events')->where('tenant_id',$tenant->value)->where('event_id',$journal['source_event_id'])->first();
        if (!$event || !hash_equals($journal['source_digest'],$event->event_digest)) throw new ContextDenied();
        $key=$event->assignment_revision.'|'.$event->period_index.'|'.$event->feature;
        if (!isset($seen[$key])) {
            $this->ledger->reconcile(Scope::tenant($tenant),$tenant,(int)$event->assignment_revision,(int)$event->period_index,FeatureEntitlement::from($event->feature));
            $seen[$key]=true;
        }
    }

    private function invoiceQuery(TenantId $tenant): \Illuminate\Database\Query\Builder
    {
        return DB::table('dea_invoices')->where('tenant_id',$tenant->value);
    }

    private function fingerprint(TenantId $tenant,string $id,string $kind,int $profile,array $journals,?string $corrects): string
    {
        return $this->digest([$tenant->value,$id,$kind,$profile,$journals,$corrects]);
    }

    private function checked(TenantId $tenant,object $row): array
    {
        $stored=DB::table('dea_invoice_profiles')->where('tenant_id',$tenant->value)->where('revision',$row->profile_revision)->first();
        if (!$stored) throw new ContextDenied();
        $profile=$this->profile((array)$stored);
        $snapshot=json_decode($row->profile_snapshot,true,32,JSON_THROW_ON_ERROR);
        if (!is_array($snapshot) || $this->digest($snapshot)!==$this->digest($profile) || $row->currency!==$profile['currency'] || $row->finalized_at<$profile['published_at'] || (int)$row->number<1) throw new ContextDenied();
        TenantRows::parseTimestamp($row->finalized_at);
        if (!in_array($row->kind,['invoice','credit_note'],true) || (($row->kind==='credit_note')!==($row->corrects_id!==null))) throw new ContextDenied();
        $raw=DB::table('dea_invoice_lines')->where('tenant_id',$tenant->value)->where('invoice_id',$row->id)->orderBy('line_no')->limit(InvoiceTotals::MAX_LINES+1)->get();
        if ($raw->count()<1 || $raw->count()>InvoiceTotals::MAX_LINES) throw new ContextDenied();
        $lines=[];$ids=[];$amounts=[];
        foreach ($raw as $i=>$line) {
            $j=$this->journal($tenant,$line->journal_id);
            if ((int)$line->line_no!==$i+1 || $j['currency']!==$row->currency || $j['kind']!==($row->kind==='invoice'?'usage_charge':'reversal') || !hash_equals($line->journal_digest,$j['journal_digest']) || $j['posted_at']>$row->finalized_at || (int)$line->net_minor!==$j['amount_minor']) throw new ContextDenied();
            $ids[]=$line->journal_id;$amounts[]=$j['amount_minor'];
            $lines[]=['line_no'=>$i+1,'journal_id'=>$line->journal_id,'journal_digest'=>$line->journal_digest,'net_minor'=>(int)$line->net_minor,'tax_minor'=>(int)$line->tax_minor,'total_minor'=>(int)$line->total_minor];
        }
        $totals=(new InvoiceTotals($row->currency,$profile['tax_basis_points'],$amounts))->snapshot();
        foreach ($lines as $i=>$line) foreach ($totals['lines'][$i] as $k=>$v) if ($line[$k]!==$v) throw new ContextDenied();
        foreach (['net_minor','tax_minor','total_minor'] as $k) if ((int)$row->$k!==$totals[$k]) throw new ContextDenied();
        if ($row->kind==='invoice') {
            $sorted=$ids;sort($sorted,SORT_STRING);
            if ($sorted!==$ids) throw new ContextDenied();
            $fp=$this->fingerprint($tenant,$row->id,'invoice',$profile['revision'],$ids,null);
        } else {
            $original=$this->invoiceQuery($tenant)->where('id',$row->corrects_id)->first();
            if (!$original || $original->kind!=='invoice' || $original->finalized_at>$row->finalized_at || (int)$original->profile_revision!==$profile['revision'] || (int)$original->number>=(int)$row->number) throw new ContextDenied();
            $prior=$this->checked($tenant,$original);
            if (count($prior['lines'])!==count($lines) || $prior['total_minor']!==$totals['total_minor']) throw new ContextDenied();
            foreach ($lines as $i=>$line) if ($this->journal($tenant,$line['journal_id'])['reverses_id']!==$prior['lines'][$i]['journal_id']) throw new ContextDenied();
            $fp=$this->fingerprint($tenant,$row->id,'credit_note',$profile['revision'],[],$row->corrects_id);
        }
        if (!hash_equals($row->request_digest,$fp)) throw new ContextDenied();
        $doc=['tenant_id'=>$tenant->value,'id'=>$row->id,'number'=>(int)$row->number,'kind'=>$row->kind,'corrects_id'=>$row->corrects_id,'profile_revision'=>$profile['revision'],'currency'=>$row->currency,'net_minor'=>$totals['net_minor'],'tax_minor'=>$totals['tax_minor'],'total_minor'=>$totals['total_minor'],'finalized_at'=>$row->finalized_at,'profile'=>$profile,'lines'=>$lines,'request_digest'=>$fp];
        if (!hash_equals($row->document_digest,$this->digest($doc))) throw new ContextDenied();
        return $doc+['document_digest'=>$row->document_digest];
    }

    private function write(TenantId $tenant,string $id,string $kind,?string $corrects,array $profile,array $journals,string $fp): array
    {
        $seq=DB::table('dea_invoice_sequences')->where('tenant_id',$tenant->value);
        $last=(clone $seq)->lockForUpdate()->first();
        $previous=$last?(int)$last->last_number:0;
        $latest=$this->invoiceQuery($tenant)->orderByDesc('number')->first();
        $max=$latest?(int)$latest->number:0;
        if ($previous!==$max || $previous!==$this->invoiceQuery($tenant)->count() || $previous===PHP_INT_MAX) throw new ContextDenied();
        $number=$previous+1;
        $at=TenantRows::stamp($this->clock->now());
        if ($at<$profile['published_at'] || ($latest && $at<$latest->finalized_at)) throw new ContextDenied();
        $totals=(new InvoiceTotals($profile['currency'],$profile['tax_basis_points'],array_column($journals,'amount_minor')))->snapshot();
        $lines=[];
        foreach ($journals as $i=>$j) {
            if ($j['currency']!==$profile['currency'] || $j['posted_at']>$at) throw new ContextDenied();
            $lines[]=['line_no'=>$i+1,'journal_id'=>$j['id'],'journal_digest'=>$j['journal_digest']]+$totals['lines'][$i];
        }
        $doc=['tenant_id'=>$tenant->value,'id'=>$id,'number'=>$number,'kind'=>$kind,'corrects_id'=>$corrects,'profile_revision'=>$profile['revision'],'currency'=>$profile['currency'],'net_minor'=>$totals['net_minor'],'tax_minor'=>$totals['tax_minor'],'total_minor'=>$totals['total_minor'],'finalized_at'=>$at,'profile'=>$profile,'lines'=>$lines,'request_digest'=>$fp];
        $row=array_diff_key($doc,['profile'=>true,'lines'=>true])+['profile_snapshot'=>json_encode($profile,JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE),'document_digest'=>$this->digest($doc)];
        DB::table('dea_invoices')->insert($row);
        foreach ($lines as $line) DB::table('dea_invoice_lines')->insert(['tenant_id'=>$tenant->value,'invoice_id'=>$id]+$line);
        if (!$last) DB::table('dea_invoice_sequences')->insert(['tenant_id'=>$tenant->value,'last_number'=>$number]);
        elseif ($seq->where('last_number',$previous)->update(['last_number'=>$number])!==1) throw new ContextDenied();
        return $this->checked($tenant,(object)$row);
    }

    public function finalize(Scope $platform,TenantId $tenant,string $id,int $profileRevision,array $journalIds): array
    {
        $platform->requirePlatform();$this->gate();$this->uuid($id);
        if ($profileRevision<1 || !array_is_list($journalIds) || count($journalIds)<1 || count($journalIds)>InvoiceTotals::MAX_LINES) throw new ContextDenied();
        foreach ($journalIds as $j) {if (!is_string($j)) throw new ContextDenied();$this->uuid($j);}
        if (count(array_unique($journalIds))!==count($journalIds)) throw new ContextDenied();
        sort($journalIds,SORT_STRING);
        $fp=$this->fingerprint($tenant,$id,'invoice',$profileRevision,$journalIds,null);
        return DB::transaction(function () use ($tenant,$id,$profileRevision,$journalIds,$fp): array {
            $this->lock($tenant);
            $old=$this->invoiceQuery($tenant)->where('id',$id)->first();
            if ($old) {
                if (!hash_equals($old->request_digest,$fp)) throw new ContextDenied();
                return $this->checked($tenant,$old);
            }
            $p=DB::table('dea_invoice_profiles')->where('tenant_id',$tenant->value)->orderByDesc('revision')->first();
            if (!$p || (int)$p->revision!==$profileRevision) throw new ContextDenied();
            $profile=$this->profile((array)$p);$journals=[];$reconciled=[];
            foreach ($journalIds as $jid) {
                $j=$this->journal($tenant,$jid);
                if ($j['kind']!=='usage_charge' || DB::table('dea_ledger_journals')->where('tenant_id',$tenant->value)->where('reverses_id',$jid)->exists() || DB::table('dea_invoice_lines')->where('tenant_id',$tenant->value)->where('journal_id',$jid)->exists()) throw new ContextDenied();
                $this->reconcileJournalSource($tenant,$j,$reconciled);
                $journals[]=$j;
            }
            return $this->write($tenant,$id,'invoice',null,$profile,$journals,$fp);
        },3);
    }

    public function credit(Scope $platform,TenantId $tenant,string $id,string $original): array
    {
        $platform->requirePlatform();$this->gate();$this->uuid($id);$this->uuid($original);
        return DB::transaction(function () use ($platform,$tenant,$id,$original): array {
            $this->lock($tenant);
            $base=$this->invoiceQuery($tenant)->where('id',$original)->first();
            if (!$base || $base->kind!=='invoice') throw new ContextDenied();
            $prior=$this->checked($tenant,$base);
            $fp=$this->fingerprint($tenant,$id,'credit_note',$prior['profile_revision'],[],$original);
            $old=$this->invoiceQuery($tenant)->where('id',$id)->first();
            if ($old) {
                if (!hash_equals($old->request_digest,$fp)) throw new ContextDenied();
                return $this->checked($tenant,$old);
            }
            if ($this->invoiceQuery($tenant)->where('corrects_id',$original)->exists()) throw new ContextDenied();
            $journals=[];$reconciled=[];
            foreach ($prior['lines'] as $line) {
                $this->reconcileJournalSource($tenant,$this->journal($tenant,$line['journal_id']),$reconciled);
                $rev=DB::table('dea_ledger_journals')->where('tenant_id',$tenant->value)->where('reverses_id',$line['journal_id'])->first();
                $j=$rev?$this->journal($tenant,$rev->id):$this->ledger->reverse($platform,$tenant,(string)Str::uuid(),$line['journal_id']);
                if (DB::table('dea_invoice_lines')->where('tenant_id',$tenant->value)->where('journal_id',$j['id'])->exists()) throw new ContextDenied();
                $journals[]=$j;
            }
            return $this->write($tenant,$id,'credit_note',$original,$prior['profile'],$journals,$fp);
        },3);
    }

    public function read(Scope $scope,TenantId $tenant,string $id): ?array
    {
        $scope->requireTenant($tenant);$this->gate();$this->uuid($id);
        return DB::transaction(function () use ($tenant,$id): ?array {
            $this->lock($tenant);
            $row=$this->invoiceQuery($tenant)->where('id',$id)->first();
            return $row?$this->checked($tenant,$row):null;
        },3);
    }

    public function reconcile(Scope $scope,TenantId $tenant,string $id): array
    {
        $scope->requireTenant($tenant);$this->gate();$this->uuid($id);
        return DB::transaction(function () use ($tenant,$id): array {
            $this->lock($tenant);
            $row=$this->invoiceQuery($tenant)->where('id',$id)->first();
            if (!$row || $row->kind!=='invoice') throw new ContextDenied();
            $doc=$this->checked($tenant,$row);
            $note=$this->invoiceQuery($tenant)->where('corrects_id',$id)->first();
            $credited=$note?$this->checked($tenant,$note)['total_minor']:0;
            $uncredited=0;
            if (!$note) foreach ($doc['lines'] as $line) {
                $rev=DB::table('dea_ledger_journals')->where('tenant_id',$tenant->value)->where('reverses_id',$line['journal_id'])->first();
                if ($rev) {
                    $checked=$this->journal($tenant,$rev->id);
                    if ($checked['kind']!=='reversal' || $checked['reverses_id']!==$line['journal_id']) throw new ContextDenied();
                    $uncredited++;
                }
            }
            return ['currency'=>$doc['currency'],'invoice_minor'=>$doc['total_minor'],'credited_minor'=>$credited,'net_minor'=>$doc['total_minor']-$credited,'uncredited_reversals'=>$uncredited,'status'=>$note?'credited':($uncredited?'correction_required':'finalized')];
        },3);
    }
}
