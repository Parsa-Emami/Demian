<?php
declare(strict_types=1);
namespace Tests\Feature;

use App\Infrastructure\Tenancy\DatabasePosImports;
use App\Infrastructure\Tenancy\NativeSettlement;
use App\Infrastructure\Tenancy\TenantRows;
use Domain\Tenancy\Scope;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\Support\Dea21Fixture as F;
use Tests\Support\NativeSettlementFixture as N;
use Tests\TestCase;

final class PosImportTest extends TestCase
{
    use RefreshDatabase;

    private function deny(callable $fn): void
    {
        try {$fn();self::fail('Invalid POS import accepted.');}
        catch(\DomainException|\InvalidArgumentException|\JsonException $e){self::assertNotSame('',$e->getMessage());}
    }

    private function connection($p,string $secret): array
    {
        return ['enabled'=>true,'tenant_id'=>$p->tenantId->value,'branch_id'=>$p->branchId->value,'tenant_revision'=>(int)DB::table('dea_tenants')->where('id',$p->tenantId->value)->value('revision'),'branch_revision'=>(int)DB::table('dea_branches')->where('tenant_id',$p->tenantId->value)->where('id',$p->branchId->value)->value('revision'),'keys'=>['k1'=>$secret]];
    }

    private function event(N $clock,string $event='sale-1',string $receipt='receipt-1',int $sequence=1,string $kind='sale',int $adjustment=0,?string $native=null): array
    {
        return ['schema_version'=>1,'event_id'=>$event,'receipt_id'=>$receipt,'sequence'=>$sequence,'kind'=>$kind,'currency'=>'IRR','gross_minor'=>$kind==='sale'?2500:0,'discount_minor'=>$kind==='sale'?1000:0,'adjustment_minor'=>$adjustment,'occurred_at'=>TenantRows::stamp($clock->at),'native_receipt_id'=>$native];
    }

    private function send(N $clock,string $connection,array $c,array|string $event,?string $timestamp=null,?string $signature=null,?Scope $scope=null): array
    {
        $raw=is_array($event)?json_encode($event,JSON_THROW_ON_ERROR|JSON_UNESCAPED_SLASHES):$event;
        $time=$timestamp??(string)$clock->at->getTimestamp();
        $binding=DatabasePosImports::binding($connection,$c['tenant_id'],$c['branch_id'],$c['tenant_revision'],$c['branch_revision']);
        $sig=$signature??hash_hmac('sha256','demian-pos-v1.'.$binding.'.k1.'.$time.'.'.$raw,hex2bin($c['keys']['k1']));
        return app(DatabasePosImports::class)->ingest($scope??Scope::platform(),$connection,$raw,$time,'k1',$sig);
    }

    public function test_authentication_idempotency_ordering_refunds_and_stable_scope(): void
    {
        $clock=N::enable();[$a,$oa]=F::tenant(1);[$b,$ob]=F::tenant(2);
        $aConfig=$this->connection($a,bin2hex(random_bytes(32)));$bConfig=$this->connection($b,bin2hex(random_bytes(32)));
        config(['dea-pos.connections'=>['a'=>$aConfig,'b'=>$bConfig]]);
        $sale=$this->event($clock);
        $this->deny(fn()=>$this->send($clock,'a',$aConfig,$sale));
        config(['dea-pos.fixture_enabled'=>true]);
        $this->deny(fn()=>$this->send($clock,'a',$aConfig,$sale,scope:Scope::tenant($a->tenantId)));
        $this->deny(fn()=>$this->send($clock,'a',$aConfig,$sale,(string)($clock->at->getTimestamp()-301)));
        $this->deny(fn()=>$this->send($clock,'a',$aConfig,$sale,signature:str_repeat('0',64)));
        $this->deny(fn()=>$this->send($clock,'b',$aConfig,$sale));
        $this->deny(fn()=>$this->send($clock,'a',$aConfig,$sale+['customer'=>'forbidden']));
        $this->deny(fn()=>$this->send($clock,'a',$aConfig,json_encode($sale,JSON_THROW_ON_ERROR).' '));
        self::assertSame(0,DB::table('dea_pos_receipts')->count());
        self::assertFalse($this->send($clock,'a',$aConfig,$sale)['duplicate']);
        self::assertTrue($this->send($clock,'a',$aConfig,$sale)['duplicate']);
        $this->deny(fn()=>$this->send($clock,'a',$aConfig,array_replace($sale,['gross_minor'=>2600])));
        $this->deny(fn()=>$this->send($clock,'a',$aConfig,array_replace($sale,['event_id'=>'other-sale'])));
        $refund=$this->event($clock,'r2','receipt-1',2,'refund',600);
        $last=$this->event($clock,'r3','receipt-1',3,'refund',900);
        $this->deny(fn()=>$this->send($clock,'a',$aConfig,$last));
        self::assertFalse($this->send($clock,'a',$aConfig,$refund)['duplicate']);
        $this->deny(fn()=>$this->send($clock,'a',$aConfig,array_replace($last,['adjustment_minor'=>901])));
        $this->deny(fn()=>$this->send($clock,'a',$aConfig,array_replace($last,['currency'=>'EUR'])));
        $this->deny(fn()=>$this->send($clock,'a',$aConfig,array_replace($last,['kind'=>'cancel'])));
        self::assertFalse($this->send($clock,'a',$aConfig,$last)['duplicate']);
        self::assertTrue($this->send($clock,'a',$aConfig,$last)['duplicate']);
        $this->deny(fn()=>$this->send($clock,'a',$aConfig,$this->event($clock,'r4','receipt-1',4,'refund',1)));
        self::assertFalse($this->send($clock,'b',$bConfig,$sale)['duplicate']);
        $cancelSale=$this->event($clock,'sale-2','receipt-2');
        $this->send($clock,'a',$aConfig,$cancelSale);
        $cancel=$this->event($clock,'c2','receipt-2',2,'cancel',1500);
        $this->send($clock,'a',$aConfig,$cancel);
        $this->deny(fn()=>$this->send($clock,'a',$aConfig,$this->event($clock,'c3','receipt-2',3,'refund',1)));
        $rotated=$aConfig;$rotated['keys']['k1']=bin2hex(random_bytes(32));
        config(['dea-pos.connections'=>['a'=>$rotated,'b'=>$bConfig]]);
        self::assertTrue($this->send($clock,'a',$rotated,$sale)['duplicate']);
        config(['dea-pos.connections'=>['a'=>$bConfig,'b'=>$bConfig]]);
        $this->deny(fn()=>$this->send($clock,'a',$bConfig,$sale));
        self::assertSame(3,DB::table('dea_pos_receipts')->count());self::assertSame(6,DB::table('dea_pos_events')->count());
        self::assertSame(2,DB::table('dea_pos_connections')->count());
        $serialized=json_encode(DB::table('dea_pos_events')->get(),JSON_THROW_ON_ERROR);
        foreach(['receipt-1','sale-1',$aConfig['keys']['k1'],$bConfig['keys']['k1']] as $secret)self::assertStringNotContainsString($secret,$serialized);
        self::assertSame(0,DB::table('dea_native_receipts')->count());
    }

    public function test_native_receipt_matching_is_unique_and_does_not_reverse_coupon(): void
    {
        $clock=N::enable();[$a,$oa]=F::tenant(1);[$b,$ob]=F::tenant(2);[, $cashier]=F::cashier($a,$oa,3,'checkout-1');
        $d=$clock->seed($a,$oa);$clock->at=$d['end'];$s=app(NativeSettlement::class);
        $s->finalize($a->host->value,$oa,$d['calendar'],$a->branchId->value);
        $coupon=DB::table('dea_native_coupons')->where('tenant_id',$a->tenantId->value)->value('id');
        $receipt=$s->redeem($a->host->value,$cashier,$coupon,(string)Str::uuid(),2500,'IRR');
        $aConfig=$this->connection($a,bin2hex(random_bytes(32)));$bConfig=$this->connection($b,bin2hex(random_bytes(32)));
        config(['dea-pos.fixture_enabled'=>true,'dea-pos.connections'=>['a'=>$aConfig,'b'=>$bConfig,'another'=>$aConfig]]);
        $sale=$this->event($clock,native:$receipt['id']);
        $this->deny(fn()=>$this->send($clock,'b',$bConfig,$sale));
        $this->deny(fn()=>$this->send($clock,'a',$aConfig,array_replace($sale,['gross_minor'=>2501])));
        $this->deny(fn()=>$this->send($clock,'a',$aConfig,array_replace($sale,['currency'=>'EUR'])));
        self::assertFalse($this->send($clock,'a',$aConfig,$sale)['ledger_posted']);
        $this->deny(fn()=>$this->send($clock,'another',$aConfig,$sale));
        $this->send($clock,'a',$aConfig,$this->event($clock,'refund-1','receipt-1',2,'refund',1500));
        self::assertSame(1,DB::table('dea_pos_receipts')->where('native_receipt_id',$receipt['id'])->count());
        self::assertSame(1,DB::table('dea_native_receipts')->count());
        self::assertSame(1000,$s->reconcile($a->host->value,$oa,$d['calendar'])['redeemed_minor']);
        self::assertSame(0,DB::table('dea_ledger_journals')->count());
    }
}
