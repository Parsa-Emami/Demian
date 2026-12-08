<?php
declare(strict_types=1);
namespace App\Infrastructure\Tenancy;

use App\Application\Tenancy\Audit\AuditChainV1;
use App\Application\Tenancy\ContextDenied;
use Domain\Shared\Clock;
use Domain\Tenancy\Scope;
use Domain\Tenancy\ScopeKind;
use Illuminate\Support\Facades\DB;
use Illuminate\Database\Query\Builder;
use DomainException;
use SensitiveParameter;

final readonly class DatabaseAuditIntegrity
{
    public function __construct(private Clock $clock) {}

    private function chain(Scope $scope): AuditChainV1
    {
        $key=config('dea-audit-integrity.fixture_key');
        if (!app()->environment('testing') || config('dea-audit-integrity.fixture_enabled')!==true || !is_string($key)) throw new ContextDenied();
        return $scope->kind===ScopeKind::Platform?new AuditChainV1('platform','platform',$key):new AuditChainV1('tenant',$scope->tenantId()->value,$key);
    }

    private function lock(Scope $scope): void
    {
        if ($scope->kind===ScopeKind::Platform) {
            $scope->requirePlatform();
            if (!DB::table('dea_platform_audit_checkpoint_lock')->where('id',1)->lockForUpdate()->first()) throw new ContextDenied();
        } else {
            $id=$scope->tenantId();$scope->requireTenant($id);
            if (!DB::table('dea_tenants')->where('id',$id->value)->lockForUpdate()->first()) throw new ContextDenied();
        }
    }

    private function checkpoints(Scope $scope): Builder
    {
        return $scope->kind===ScopeKind::Platform?DB::table('dea_platform_audit_checkpoints'):DB::table('dea_tenant_audit_checkpoints')->where('tenant_id',$scope->tenantId()->value);
    }

    private function source(Scope $scope): Builder
    {
        return $scope->kind===ScopeKind::Platform?DB::table('dea_platform_audit'):DB::table('dea_authorization_audit')->where('tenant_id',$scope->tenantId()->value);
    }

    private function normalize(object $row,Scope $scope): array
    {
        $id=(int)$row->id;
        if ((string)$id!==(string)$row->id || $id<1) throw new DomainException('Audit row ID invalid.');
        if ($scope->kind===ScopeKind::Platform) return ['id'=>$id,'operator_id'=>$row->operator_id,'tenant_id'=>$row->tenant_id,'action'=>$row->action,'reason_digest'=>$row->reason_digest,'occurred_at'=>$row->occurred_at];
        if ($row->tenant_id!==$scope->tenantId()->value || (string)(int)$row->resource_revision!==(string)$row->resource_revision) throw new DomainException('Audit scope or revision invalid.');
        return ['id'=>$id,'tenant_id'=>$row->tenant_id,'actor_staff_id'=>$row->actor_staff_id,'actor_membership_id'=>$row->actor_membership_id,'actor_role'=>$row->actor_role,'permission'=>$row->permission,'resource_id'=>$row->resource_id,'resource_revision'=>(int)$row->resource_revision,'occurred_at'=>$row->occurred_at];
    }

    private function receipt(object $row,AuditChainV1 $chain): array
    {
        foreach (['sequence','row_count'] as $field) if ((string)(int)$row->$field!==(string)$row->$field) throw new DomainException('Checkpoint integer invalid.');
        return ['schema'=>1,'kind'=>$chain->kind,'scope_ref'=>$row->scope_ref,'sequence'=>(int)$row->sequence,'row_count'=>(int)$row->row_count,'head_digest'=>$row->head_digest,'previous_seal'=>$row->previous_seal,'created_at'=>$row->created_at,'seal'=>$row->seal];
    }

    private function inspectLocked(Scope $scope,AuditChainV1 $chain,?array $anchor): array
    {
        $now=TenantRows::stamp($this->clock->now());
        $rows=$this->source($scope)->orderBy('id')->limit(AuditChainV1::MAX_ROWS+1)->lockForUpdate()->get();
        $checkpoints=$this->checkpoints($scope)->orderBy('sequence')->limit(AuditChainV1::MAX_CHECKPOINTS+1)->lockForUpdate()->get();
        if ($rows->count()>AuditChainV1::MAX_ROWS || $checkpoints->count()>AuditChainV1::MAX_CHECKPOINTS) throw new DomainException('Audit verification bound exceeded; no partial result.');
        $heads=[AuditChainV1::GENESIS];$lastId=0;
        foreach ($rows as $row) {
            $v=$this->normalize($row,$scope);
            if ($v['id']<=$lastId || $v['occurred_at']>$now) throw new DomainException('Invalid audit source order or time.');
            $heads[]=$chain->extend($heads[count($heads)-1],$v);$lastId=$v['id'];
        }
        $previous=AuditChainV1::GENESIS;$last=null;$anchored=false;
        if ($anchor!==null) $chain->validateCheckpoint($anchor);
        foreach ($checkpoints as $i=>$row) {
            $cp=$this->receipt($row,$chain);$chain->validateCheckpoint($cp);
            if ($cp['sequence']!==$i+1 || !hash_equals($previous,$cp['previous_seal']) || !isset($heads[$cp['row_count']]) || !hash_equals($heads[$cp['row_count']],$cp['head_digest']) || $cp['created_at']>$now || ($last!==null && ($cp['row_count']<=$last['row_count'] || $cp['created_at']<$last['created_at']))) throw new DomainException('Audit history integrity failed.');
            if ($anchor!==null && $cp['sequence']===$anchor['sequence']) {
                if ($cp!==$anchor) throw new DomainException('External checkpoint mismatch.');
                $anchored=true;
            }
            $previous=$cp['seal'];$last=$cp;
        }
        if ($anchor!==null && !$anchored) throw new DomainException('External checkpoint missing from local history.');
        return ['schema'=>1,'kind'=>$chain->kind,'scope_ref'=>$chain->scopeRef,'source_rows'=>$rows->count(),'sealed_rows'=>$last['row_count']??0,'unsealed_rows'=>$rows->count()-($last['row_count']??0),'status'=>$last===null?'uncheckpointed':($rows->count()===$last['row_count']?'checkpoint_prefix_intact':'unsealed_tail'),'external_anchor_verified'=>$anchored,'latest_checkpoint'=>$last,'production_authorized'=>false,'head'=>$heads[count($heads)-1]];
    }

    public function inspect(Scope $scope,?array $externalAnchor=null): array
    {
        $chain=$this->chain($scope);
        return DB::transaction(function() use ($scope,$chain,$externalAnchor): array {
            $this->lock($scope);
            $result=$this->inspectLocked($scope,$chain,$externalAnchor);unset($result['head']);
            return $result;
        },3);
    }

    public function capture(Scope $scope,?array $externalAnchor=null): array
    {
        $chain=$this->chain($scope);
        return DB::transaction(function() use ($scope,$chain,$externalAnchor): array {
            $this->lock($scope);$r=$this->inspectLocked($scope,$chain,$externalAnchor);$last=$r['latest_checkpoint'];
            if ($last!==null && $r['unsealed_rows']===0) return ['checkpoint'=>$last,'duplicate'=>true,'external_anchor_verified'=>$r['external_anchor_verified'],'production_authorized'=>false];
            $cp=$chain->checkpoint(($last['sequence']??0)+1,$r['source_rows'],$r['head'],$last['seal']??AuditChainV1::GENESIS,TenantRows::stamp($this->clock->now()));
            if ($last!==null && $cp['created_at']<$last['created_at']) throw new DomainException('Audit checkpoint clock regressed.');
            $data=$cp;unset($data['schema'],$data['kind']);
            if ($scope->kind!==ScopeKind::Platform) $data=['tenant_id'=>$scope->tenantId()->value]+$data;
            $table=$scope->kind===ScopeKind::Platform?'dea_platform_audit_checkpoints':'dea_tenant_audit_checkpoints';
            DB::table($table)->insert($data);
            return ['checkpoint'=>$cp,'duplicate'=>false,'external_anchor_verified'=>$r['external_anchor_verified'],'production_authorized'=>false];
        },3);
    }
}
