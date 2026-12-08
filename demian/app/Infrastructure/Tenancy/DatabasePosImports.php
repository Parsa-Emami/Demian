<?php
declare(strict_types=1);
namespace App\Infrastructure\Tenancy;

use App\Application\Tenancy\ContextDenied;
use App\Application\Tenancy\Pos\SignedPosFixtureAdapter;
use Domain\Shared\Clock;
use Domain\Tenancy\Scope;
use Domain\Tenancy\TenantId;
use Illuminate\Support\Facades\DB;
use SensitiveParameter;

final readonly class DatabasePosImports
{
    public function __construct(private SignedPosFixtureAdapter $adapter,private NativeSettlement $settlement,private Clock $clock) {}

    public static function binding(string $connection,string $tenant,string $branch,int $tenantRevision,int $branchRevision): string
    {
        return hash('sha256',json_encode(['dea49-pos-v1',$connection,$tenant,$branch,$tenantRevision,$branchRevision],JSON_THROW_ON_ERROR));
    }

    public function ingest(Scope $platform,string $connection,#[SensitiveParameter] string $raw,string $timestamp,string $keyId,#[SensitiveParameter] string $signature): array
    {
        $platform->requirePlatform();
        if (!app()->environment('testing') || config('dea-pos.fixture_enabled')!==true || !LegacyHostBoundary::enabled() || !preg_match('/\A[a-z0-9_-]{1,32}\z/D',$connection)) throw new ContextDenied();
        $config=config('dea-pos.connections');$c=is_array($config)?($config[$connection]??null):null;
        if (!is_array($c) || ($c['enabled']??null)!==true || !is_string($c['tenant_id']??null) || !is_string($c['branch_id']??null) || !is_int($c['tenant_revision']??null) || !is_int($c['branch_revision']??null) || $c['tenant_revision']<1 || $c['branch_revision']<1 || !is_array($c['keys']??null)) throw new ContextDenied();
        $tenant=(new TenantId($c['tenant_id']))->value;$branch=(new \Domain\Tenancy\Branch\BranchId($c['branch_id']))->value;
        $binding=self::binding($connection,$tenant,$branch,$c['tenant_revision'],$c['branch_revision']);
        $event=$this->adapter->verify($binding,$raw,$timestamp,$keyId,$signature,$c['keys']);
        $at=TenantRows::parseTimestamp($event->occurredAt);$now=$this->clock->now();
        if ($at>$now || $at<$now->setTimezone(new \DateTimeZone('UTC'))->modify('-90 days')) throw new ContextDenied();
        $scope=['tenant_id'=>$tenant,'branch_id'=>$branch,'connection_id'=>$connection];
        $receiptRef=hash('sha256',json_encode([$binding,'receipt',$event->receiptId],JSON_THROW_ON_ERROR));
        $eventRef=hash('sha256',json_encode([$binding,'event',$event->eventId],JSON_THROW_ON_ERROR));
        $digest=hash('sha256',$raw);
        return DB::transaction(function() use ($c,$tenant,$branch,$scope,$receiptRef,$eventRef,$digest,$event,$at,$now,$keyId,$binding): array {
            $t=DB::table('dea_tenants')->where('id',$tenant)->where('state','active')->lockForUpdate()->first();
            $b=DB::table('dea_branches')->where(['tenant_id'=>$tenant,'id'=>$branch,'state'=>'active'])->lockForUpdate()->first();
            if (!$t || !$b || (int)$t->revision!==$c['tenant_revision'] || (int)$b->revision!==$c['branch_revision'] || DB::table('dea_legacy_migrations')->where('tenant_id',$tenant)->exists()) throw new ContextDenied();
            $registered=DB::table('dea_pos_connections')->where('connection_id',$scope['connection_id'])->lockForUpdate()->first();
            if ($registered) {
                if ($registered->tenant_id!==$tenant || $registered->branch_id!==$branch || !hash_equals($registered->binding_digest,$binding)) throw new ContextDenied();
            } else DB::table('dea_pos_connections')->insert($scope+['binding_digest'=>$binding,'created_at'=>TenantRows::stamp($now)]);
            $events=DB::table('dea_pos_events')->where($scope);
            $old=(clone $events)->where('event_ref',$eventRef)->first();
            if ($old) {
                if (!hash_equals($old->payload_digest,$digest) || $old->receipt_ref!==$receiptRef || $old->binding_digest!==$binding) throw new ContextDenied();
                return ['accepted'=>true,'duplicate'=>true,'sequence'=>(int)$old->sequence,'ledger_posted'=>false];
            }
            $sales=DB::table('dea_pos_receipts')->where($scope)->where('receipt_ref',$receiptRef);
            $sale=$sales->lockForUpdate()->first();
            if ($event->kind==='sale') {
                if ($sale) throw new ContextDenied();
                if ($event->nativeReceiptId!==null) {
                    if (DB::table('dea_pos_receipts')->where('tenant_id',$tenant)->where('native_receipt_id',$event->nativeReceiptId)->exists()) throw new ContextDenied();
                    $this->settlement->verifyPosReceipt($tenant,$c['tenant_revision'],$branch,$c['branch_revision'],$event->nativeReceiptId,$event->currency,$event->grossMinor,$event->discountMinor,$at);
                }
                DB::table('dea_pos_receipts')->insert($scope+['receipt_ref'=>$receiptRef,'binding_digest'=>$binding,'tenant_revision'=>$c['tenant_revision'],'branch_revision'=>$c['branch_revision'],'currency'=>$event->currency,'gross_minor'=>$event->grossMinor,'discount_minor'=>$event->discountMinor,'sold_at'=>$event->occurredAt,'native_receipt_id'=>$event->nativeReceiptId]);
            } else {
                if (!$sale || $sale->binding_digest!==$binding || $sale->currency!==$event->currency || $event->occurredAt<$sale->sold_at) throw new ContextDenied();
                $stream=(clone $events)->where('receipt_ref',$receiptRef)->orderBy('sequence')->limit(102)->get();
                if ($stream->count()!==$event->sequence-1 || $stream->count()>100 || $stream->first()->kind!=='sale' || $stream->last()->occurred_at>$event->occurredAt) throw new ContextDenied();
                $gross=(int)$sale->gross_minor;$discount=(int)$sale->discount_minor;
                if ($gross<1 || $gross>1000000000000 || $discount<0 || $discount>$gross) throw new ContextDenied();
                $net=$gross-$discount;$adjusted=0;
                foreach ($stream as $i=>$row) {
                    if ((int)$row->sequence!==$i+1 || $row->binding_digest!==$binding || $row->kind==='cancel' || ($i>0 && $row->kind!=='refund')) throw new ContextDenied();
                    $amount=(int)$row->adjustment_minor;
                    if (($i===0 && $amount!==0) || ($i>0 && ($amount<1 || $amount>$net-$adjusted)) || $row->occurred_at<$sale->sold_at || ($i>0 && $row->occurred_at<$stream[$i-1]->occurred_at)) throw new ContextDenied();
                    $adjusted+=$amount;
                }
                if ($net<1 || $adjusted<0 || $adjusted>$net || $event->adjustmentMinor>$net-$adjusted || ($event->kind==='cancel' && ($adjusted!==0 || $event->adjustmentMinor!==$net))) throw new ContextDenied();
            }
            DB::table('dea_pos_events')->insert($scope+['event_ref'=>$eventRef,'receipt_ref'=>$receiptRef,'sequence'=>$event->sequence,'kind'=>$event->kind,'adjustment_minor'=>$event->adjustmentMinor,'occurred_at'=>$event->occurredAt,'received_at'=>TenantRows::stamp($now),'key_id'=>$keyId,'binding_digest'=>$binding,'payload_digest'=>$digest]);
            return ['accepted'=>true,'duplicate'=>false,'sequence'=>$event->sequence,'ledger_posted'=>false];
        },3);
    }
}
