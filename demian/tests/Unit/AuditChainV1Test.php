<?php
declare(strict_types=1);
namespace Tests\Unit;

use App\Application\Tenancy\Audit\AuditChainV1;
use DomainException;
use PHPUnit\Framework\TestCase;

final class AuditChainV1Test extends TestCase
{
    private const A='12345678-1234-4abc-8def-000000000001';
    private const B='12345678-1234-4abc-8def-000000000002';
    private const AT='2026-12-07T12:00:00.000000Z';

    private function row(): array
    {
        return ['id'=>2,'tenant_id'=>self::A,'actor_staff_id'=>'32345678-1234-4abc-8def-000000000001','actor_membership_id'=>'42345678-1234-4abc-8def-000000000001','actor_role'=>'organization_owner','permission'=>'tenant.read','resource_id'=>self::A,'resource_revision'=>2,'occurred_at'=>self::AT];
    }

    public function test_canonical_digest_scope_key_and_checkpoint_binding(): void
    {
        $key=str_repeat('a',64);$c=new AuditChainV1('tenant',self::A,$key);
        $head=$c->extend(AuditChainV1::GENESIS,$this->row());
        self::assertMatchesRegularExpression('/^[a-f0-9]{64}$/',$head);
        self::assertSame($head,$c->extend(AuditChainV1::GENESIS,$this->row()));
        self::assertNotSame($head,$c->extend($head,$this->row()));
        self::assertNotSame($head,$c->extend(AuditChainV1::GENESIS,array_replace($this->row(),['resource_revision'=>3])));
        $other=new AuditChainV1('tenant',self::A,str_repeat('b',64));
        self::assertNotSame($head,$other->extend(AuditChainV1::GENESIS,$this->row()));
        $cp=$c->checkpoint(1,1,$head,AuditChainV1::GENESIS,self::AT);$c->validateCheckpoint($cp);
        self::assertStringNotContainsString(self::A,json_encode($cp,JSON_THROW_ON_ERROR));
        self::assertStringNotContainsString($key,var_export($c->__debugInfo(),true));
        foreach([$other,new AuditChainV1('tenant',self::B,$key),new AuditChainV1('platform','platform',$key)] as $wrong){
            try {$wrong->validateCheckpoint($cp);self::fail('Foreign checkpoint accepted.');}
            catch(DomainException $e){self::assertNotSame('',$e->getMessage());}
        }
        foreach([['row_count'=>2],['sequence'=>2],['head_digest'=>str_repeat('b',64)],['created_at'=>'2026-12-08T12:00:00.000000Z'],['seal'=>str_repeat('f',64)]] as $change){
            try {$c->validateCheckpoint(array_replace($cp,$change));self::fail('Altered checkpoint accepted.');}
            catch(DomainException $e){self::assertNotSame('',$e->getMessage());}
        }
    }

    public function test_rejects_unstructured_data_foreign_scope_and_invalid_fields(): void
    {
        $c=new AuditChainV1('tenant',self::A,str_repeat('a',64));$row=$this->row();
        foreach([$row+['password'=>'forbidden'],array_replace($row,['tenant_id'=>self::B]),array_replace($row,['resource_revision'=>'2']),array_replace($row,['permission'=>'arbitrary message']),array_replace($row,['occurred_at'=>'2026-02-31T12:00:00.000000Z']),array_replace($row,['id'=>0])] as $bad){
            try {$c->extend(AuditChainV1::GENESIS,$bad);self::fail('Invalid source accepted.');}
            catch(DomainException $e){self::assertNotSame('',$e->getMessage());}
        }
        $empty=$c->checkpoint(1,0,AuditChainV1::GENESIS,AuditChainV1::GENESIS,self::AT);$c->validateCheckpoint($empty);
        self::assertSame(0,$empty['row_count']);
    }
}
