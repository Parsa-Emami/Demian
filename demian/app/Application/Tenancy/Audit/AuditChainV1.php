<?php
declare(strict_types=1);
namespace App\Application\Tenancy\Audit;

use DateTimeImmutable;
use DateTimeZone;
use DomainException;
use SensitiveParameter;

final readonly class AuditChainV1
{
    public const GENESIS='0000000000000000000000000000000000000000000000000000000000000000';
    public const MAX_ROWS=1000;
    public const MAX_CHECKPOINTS=1000;
    private string $key;
    private string $scope;
    public string $scopeRef;

    public function __construct(public string $kind,string $scope,#[SensitiveParameter] string $key)
    {
        if (!in_array($kind,['tenant','platform'],true) || ($kind==='tenant'?!self::uuid($scope):$scope!=='platform') || !self::digest($key)) throw new DomainException('Invalid audit chain configuration.');
        $this->scope=$scope;
        $this->key=hash_hmac('sha256',self::json(['dea53-key-v1',$kind,$scope]),hex2bin($key),true);
        $this->scopeRef=$this->mac(['dea53-scope-v1',$kind,$scope]);
    }

    private static function json(array $value): string
    {
        return json_encode($value,JSON_THROW_ON_ERROR|JSON_UNESCAPED_SLASHES);
    }

    private function mac(array $value): string {return hash_hmac('sha256',self::json($value),$this->key);}
    private static function digest(mixed $v): bool {return is_string($v)&&preg_match('/\A[a-f0-9]{64}\z/D',$v)===1;}
    private static function uuid(mixed $v): bool {return is_string($v)&&preg_match('/\A[a-f0-9]{8}-[a-f0-9]{4}-[47][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}\z/D',$v)===1;}
    private static function action(mixed $v,int $limit): bool {return is_string($v)&&strlen($v)<=$limit&&preg_match('/\A[a-z][a-z0-9._-]*\z/D',$v)===1;}
    private static function timestamp(mixed $v): bool
    {
        if (!is_string($v)) return false;
        $d=DateTimeImmutable::createFromFormat('!Y-m-d\TH:i:s.u\Z',$v,new DateTimeZone('UTC'));
        return $d!==false&&$d->format('Y-m-d\TH:i:s.u\Z')===$v;
    }

    public function __debugInfo(): array {return ['kind'=>$this->kind,'scopeRef'=>$this->scopeRef,'key'=>'[redacted]'];}

    public function extend(string $previous,array $row): string
    {
        $fields=$this->kind==='tenant'
            ?['id','tenant_id','actor_staff_id','actor_membership_id','actor_role','permission','resource_id','resource_revision','occurred_at']
            :['id','operator_id','tenant_id','action','reason_digest','occurred_at'];
        if (array_keys($row)!==$fields || !self::digest($previous) || !is_int($row['id']) || $row['id']<1 || !self::timestamp($row['occurred_at'])) throw new DomainException('Invalid audit row.');
        if ($this->kind==='tenant') {
            if ($row['tenant_id']!==$this->scope) throw new DomainException('Audit tenant mismatch.');
            foreach (['tenant_id','actor_staff_id','actor_membership_id','resource_id'] as $field) if (!self::uuid($row[$field])) throw new DomainException('Invalid audit identity.');
            if (!self::action($row['actor_role'],32) || !self::action($row['permission'],64) || !is_int($row['resource_revision']) || $row['resource_revision']<1) throw new DomainException('Invalid authorization audit.');
        } elseif (!self::uuid($row['operator_id']) || ($row['tenant_id']!==null && !self::uuid($row['tenant_id'])) || !self::action($row['action'],40) || ($row['reason_digest']!==null && !self::digest($row['reason_digest']))) throw new DomainException('Invalid platform audit.');
        return $this->mac(['dea53-row-v1',$this->scopeRef,$previous,$row]);
    }

    public function checkpoint(int $sequence,int $count,string $head,string $previous,string $at): array
    {
        if ($sequence<1 || $sequence>self::MAX_CHECKPOINTS || $count<0 || $count>self::MAX_ROWS || !self::digest($head) || !self::digest($previous) || !self::timestamp($at) || ($count===0)!==($head===self::GENESIS) || ($sequence===1)!==($previous===self::GENESIS)) throw new DomainException('Invalid audit checkpoint.');
        $body=['schema'=>1,'kind'=>$this->kind,'scope_ref'=>$this->scopeRef,'sequence'=>$sequence,'row_count'=>$count,'head_digest'=>$head,'previous_seal'=>$previous,'created_at'=>$at];
        return $body+['seal'=>$this->mac(['dea53-checkpoint-v1',$body])];
    }

    public function validateCheckpoint(array $checkpoint): void
    {
        if (array_keys($checkpoint)!==['schema','kind','scope_ref','sequence','row_count','head_digest','previous_seal','created_at','seal'] || $checkpoint['schema']!==1 || $checkpoint['kind']!==$this->kind || $checkpoint['scope_ref']!==$this->scopeRef || !is_int($checkpoint['sequence']) || !is_int($checkpoint['row_count']) || !self::digest($checkpoint['head_digest']) || !self::digest($checkpoint['previous_seal']) || !is_string($checkpoint['created_at']) || !self::digest($checkpoint['seal'])) throw new DomainException('Invalid checkpoint envelope.');
        $expected=$this->checkpoint($checkpoint['sequence'],$checkpoint['row_count'],$checkpoint['head_digest'],$checkpoint['previous_seal'],$checkpoint['created_at']);
        if (!hash_equals($expected['seal'],$checkpoint['seal'])) throw new DomainException('Audit checkpoint authentication failed.');
    }
}
