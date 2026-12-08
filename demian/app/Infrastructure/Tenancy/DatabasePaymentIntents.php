<?php
declare(strict_types=1);
namespace App\Infrastructure\Tenancy;

use App\Application\Tenancy\ContextDenied;
use App\Application\Tenancy\Payments\PaymentMismatch;
use App\Application\Tenancy\Payments\PaymentProvider;
use App\Application\Tenancy\Payments\PaymentRequest;
use Domain\Shared\Clock;
use Domain\Tenancy\Scope;
use Domain\Tenancy\TenantId;
use Illuminate\Support\Facades\DB;

/** Trusted fixture commands only. No public route, money movement, capture or invoice mutation. */
final readonly class DatabasePaymentIntents
{
    public const MAX_ATTEMPTS=3;
    public function __construct(private DatabaseInvoices $invoices,private Clock $clock) {}

    private function gate(): void
    {
        if (!app()->environment('testing') || config('dea-payments.fixture_enabled')!==true || config('demian-subscriptions.invoice_fixture_enabled')!==true) throw new ContextDenied();
    }
    private function lock(TenantId $tenant): void
    {
        if (!DB::table('dea_tenants')->where('id',$tenant->value)->where('state','active')->lockForUpdate()->first() ||
            DB::table('dea_legacy_migrations')->where('tenant_id',$tenant->value)->exists()) throw new ContextDenied();
    }
    private function uuid(string $id): void
    {
        if (!preg_match('/\A[0-9a-f]{8}-[0-9a-f]{4}-[47][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\z/D',$id)) throw new ContextDenied();
    }
    private function hash(array $row): string
    {
        ksort($row);return hash('sha256',json_encode($row,JSON_THROW_ON_ERROR));
    }
    private function query(TenantId $tenant)
    {
        return DB::table('dea_payment_intents')->where('tenant_id',$tenant->value);
    }
    private function key(array $row): string
    {
        return $this->hash(['v'=>1,'tenant'=>$row['tenant_id'],'invoice'=>$row['invoice_id'],'intent'=>$row['id'],'provider'=>$row['provider'],'invoice_digest'=>$row['invoice_digest'],'amount_minor'=>$row['amount_minor'],'currency'=>$row['currency']]);
    }
    private function checked(object $record): array
    {
        $row=(array)$record;$digest=$row['row_digest'];unset($row['row_digest']);
        foreach (['amount_minor','attempts'] as $k) $row[$k]=(int)$row[$k];
        $this->uuid($row['id']);$this->uuid($row['invoice_id']);
        if (!is_string($digest) || !hash_equals($digest,$this->hash($row)) || !hash_equals($row['provider_key'],$this->key($row)) ||
            !in_array($row['provider'],['fake','sandbox'],true) || !preg_match('/\A[0-9a-f]{64}\z/D',$row['invoice_digest']) ||
            $row['attempts']<1 || $row['attempts']>self::MAX_ATTEMPTS ||
            !in_array($row['state'],['unknown','accepted','rejected','quarantined'],true) ||
            (in_array($row['state'],['accepted','rejected'],true)!==($row['reference_digest']!==null)) ||
            ($row['reference_digest']!==null&&!preg_match('/\A[0-9a-f]{64}\z/D',$row['reference_digest'])) ||
            $row['updated_at']<$row['created_at']) throw new ContextDenied();
        TenantRows::parseTimestamp($row['created_at']);TenantRows::parseTimestamp($row['updated_at']);
        new PaymentRequest($row['provider_key'],$row['amount_minor'],$row['currency']);
        return $row;
    }
    private function invoice(TenantId $tenant,string $invoice): array
    {
        $scope=Scope::tenant($tenant);$doc=$this->invoices->read($scope,$tenant,$invoice);
        if (!$doc || $doc['kind']!=='invoice' || $this->invoices->reconcile($scope,$tenant,$invoice)['status']!=='finalized') throw new ContextDenied();
        return $doc;
    }
    private function termsMatch(array $row,array $doc): bool
    {
        return $row['invoice_digest']===$doc['document_digest'] && $row['amount_minor']===$doc['total_minor'] && $row['currency']===$doc['currency'];
    }
    private function persist(TenantId $tenant,array $row): void
    {
        if ($this->query($tenant)->where('id',$row['id'])->update($row+['row_digest'=>$this->hash($row)])!==1) throw new ContextDenied();
    }
    private function view(array $row): array
    {
        return array_intersect_key($row,array_flip(['id','invoice_id','provider','currency','amount_minor','state','attempts','reference_digest']))+
            ['retry_available'=>$row['state']==='unknown'&&$row['attempts']<self::MAX_ATTEMPTS,'settled'=>false,'production_authorized'=>false];
    }

    /** Same intent/invoice/provider only. Unknown outcome is durable before transport is called.
     * Retry uses an identical provider key; a later attempt fences a stale result.
     */
    public function submit(Scope $platform,TenantId $tenant,string $id,string $invoice,PaymentProvider $provider): array
    {
        $platform->requirePlatform();$this->gate();$this->uuid($id);$this->uuid($invoice);
        $name=$provider->name();if (!in_array($name,['fake','sandbox'],true)) throw new ContextDenied();
        $reservation=DB::transaction(function() use ($tenant,$id,$invoice,$name): array {
            $this->lock($tenant);
            $old=$this->query($tenant)->where('id',$id)->first();
            if ($old) {
                $row=$this->checked($old);
                if ($row['invoice_id']!==$invoice || $row['provider']!==$name) throw new ContextDenied();
                if ($row['state']!=='unknown' || $row['attempts']>=self::MAX_ATTEMPTS) return [$row,false];
                if (!$this->termsMatch($row,$this->invoice($tenant,$invoice))) throw new ContextDenied();
                $row['attempts']++;$row['updated_at']=TenantRows::stamp($this->clock->now());
                if ($row['updated_at']<$old->updated_at) throw new ContextDenied();
                $this->persist($tenant,$row);return [$row,true];
            }
            if ($this->query($tenant)->where('invoice_id',$invoice)->exists()) throw new ContextDenied();
            $doc=$this->invoice($tenant,$invoice);$at=TenantRows::stamp($this->clock->now());
            $row=['tenant_id'=>$tenant->value,'id'=>$id,'invoice_id'=>$invoice,'provider'=>$name,'invoice_digest'=>$doc['document_digest'],
                'amount_minor'=>$doc['total_minor'],'currency'=>$doc['currency'],'state'=>'unknown','attempts'=>1,'reference_digest'=>null,'created_at'=>$at,'updated_at'=>$at];
            $row['provider_key']=$this->key($row);
            new PaymentRequest($row['provider_key'],$row['amount_minor'],$row['currency']);
            DB::table('dea_payment_intents')->insert($row+['row_digest'=>$this->hash($row)]);
            return [$row,true];
        },3);
        [$row,$send]=$reservation;
        if (!$send) return $this->view($row);
        $request=new PaymentRequest($row['provider_key'],$row['amount_minor'],$row['currency']);
        $state='unknown';$reference=null;
        try {
            $result=$provider->submit($request);
            if ($result->provider!==$name || $result->request->key!==$request->key ||
                $result->request->amountMinor!==$request->amountMinor || $result->request->currency!==$request->currency) throw new PaymentMismatch();
            $state=$result->status;$reference=$result->referenceDigest;
        } catch (PaymentMismatch) {$state='quarantined';}
        catch (\Throwable) { /* Do not log, store or propagate provider payload or exception. */ }
        return DB::transaction(function() use ($tenant,$id,$row,$state,$reference): array {
            $this->lock($tenant);$stored=$this->query($tenant)->where('id',$id)->first();
            if (!$stored) throw new ContextDenied();
            $current=$this->checked($stored);
            if ($current['attempts']!==$row['attempts'] || $current['state']!=='unknown') return $this->view($current);
            if ($state==='unknown') return $this->view($current);
            // Re-read the invoice after transport. A concurrent correction is never interpreted as payment.
            try {$matches=$this->termsMatch($current,$this->invoice($tenant,$current['invoice_id']));}
            catch (\DomainException) {$matches=false;}
            $current['state']=$matches?$state:'quarantined';$current['reference_digest']=$matches?$reference:null;
            $current['updated_at']=TenantRows::stamp($this->clock->now());
            if ($current['updated_at']<$stored->updated_at) throw new ContextDenied();
            $this->persist($tenant,$current);
            return $this->view($current);
        },3);
    }

    public function read(Scope $scope,TenantId $tenant,string $id): ?array
    {
        $scope->requireTenant($tenant);$this->gate();$this->uuid($id);
        return DB::transaction(function() use ($tenant,$id): ?array {
            $this->lock($tenant);$record=$this->query($tenant)->where('id',$id)->first();
            return $record?$this->view($this->checked($record)):null;
        },3);
    }

    /** Internal webhook correlation. Never returns raw credentials, never mutates the intent. */
    public function webhookCorrelation(Scope $platform,TenantId $tenant,PaymentRequest $request,string $referenceDigest,string $status): array
    {
        $platform->requirePlatform();$this->gate();
        return DB::transaction(function() use ($tenant,$request,$referenceDigest,$status): array {
            $this->lock($tenant);
            $record=$this->query($tenant)->where('provider_key',$request->key)->first();
            if (!$record) throw new ContextDenied();
            $row=$this->checked($record);
            if ($row['provider']!=='sandbox' || $row['amount_minor']!==$request->amountMinor || $row['currency']!==$request->currency ||
                $row['state']==='quarantined' || !$this->termsMatch($row,$this->invoice($tenant,$row['invoice_id'])) ||
                ($row['reference_digest']!==null && (!hash_equals($row['reference_digest'],$referenceDigest)||$row['state']!==$status))) throw new ContextDenied();
            return ['intent_id'=>$row['id'],'invoice_id'=>$row['invoice_id']];
        },3);
    }
}
