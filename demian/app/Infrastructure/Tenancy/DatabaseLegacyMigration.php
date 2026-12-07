<?php

declare(strict_types=1);

namespace App\Infrastructure\Tenancy;

use App\Application\Tenancy\LegacyMigrationApproval;
use Domain\Shared\Clock;
use Domain\Tenancy\Scope;
use Domain\Tenancy\TenantConcurrencyConflict;
use Domain\Tenancy\TenantState;
use Illuminate\Support\Facades\DB;
use Illuminate\Database\UniqueConstraintViolationException;
use SensitiveParameter;

final readonly class DatabaseLegacyMigration
{
    public function __construct(private LegacySourceInventory $inventory,private Clock $clock) {}

    private function conflict(): never
    {
        throw new TenantConcurrencyConflict('Legacy migration precondition or reconciliation failed.');
    }

    public function dryRun(Scope $platform,#[SensitiveParameter] string $secret): array
    {
        $platform->requirePlatform();
        $tables=$this->inventory->scan($secret);
        return ['tables'=>$tables,'digest'=>hash('sha256',LegacySourceInventory::encode($tables))];
    }

    private function lockTarget(LegacyMigrationApproval $approval): void
    {
        $row=DB::table('dea_tenants')->where('id',$approval->tenantId->value)->lockForUpdate()->first();
        if (!$row || TenantRows::tenant($row)->snapshot()->state!==TenantState::Suspended || (int)$row->revision!==$approval->tenantRevision) $this->conflict();
    }

    private function run(LegacyMigrationApproval $approval,#[SensitiveParameter] string $secret): ?object
    {
        if (strlen($secret)<32) $this->conflict();
        $row=DB::table('dea_legacy_migrations')->where('tenant_id',$approval->tenantId->value)->lockForUpdate()->first();
        if ($row && (!hash_equals($row->key_commitment,hash_hmac('sha256','dea-legacy-migration-key-v1',$secret)) || (int)$row->dataset_slot!==1 || (int)$row->tenant_revision!==$approval->tenantRevision || !hash_equals($row->snapshot_digest,$approval->snapshotDigest) || !hash_equals($row->ownership_evidence,$approval->ownershipEvidence) || !hash_equals($row->restore_evidence,$approval->restoreEvidence) || $row->checked_at!==TenantRows::stamp($approval->checkedAt))) $this->conflict();
        return $row;
    }

    public function prepare(Scope $platform,LegacyMigrationApproval $approval,#[SensitiveParameter] string $secret): void
    {
        $platform->requirePlatform();
        try { DB::transaction(function () use ($platform,$approval,$secret): void {
            $this->lockTarget($approval);
            if ($this->run($approval,$secret)) return;
            $at=$this->clock->now();
            if ($approval->checkedAt>$at || $approval->checkedAt<$at->modify('-24 hours')) $this->conflict();
            if (DB::table('dea_legacy_migrations')->lockForUpdate()->first()) $this->conflict();
            $snapshot=$this->dryRun($platform,$secret);
            if (!hash_equals($approval->snapshotDigest,$snapshot['digest'])) $this->conflict();
            DB::table('dea_legacy_migrations')->insert(['tenant_id'=>$approval->tenantId->value,'dataset_slot'=>1,'key_commitment'=>hash_hmac('sha256','dea-legacy-migration-key-v1',$secret),'tenant_revision'=>$approval->tenantRevision,'snapshot_digest'=>$approval->snapshotDigest,'ownership_evidence'=>$approval->ownershipEvidence,'restore_evidence'=>$approval->restoreEvidence,'checked_at'=>TenantRows::stamp($approval->checkedAt),'manifest'=>LegacySourceInventory::encode($snapshot['tables']),'state'=>'pending','reconciled_at'=>null]);
            foreach (LegacySourceInventory::TABLES as $table) DB::table('dea_legacy_checkpoints')->insert(['tenant_id'=>$approval->tenantId->value,'source_table'=>$table,'cursor_json'=>null,'mapped_count'=>0,'chain_digest'=>str_repeat('0',64),'finished'=>false]);
        }); } catch (UniqueConstraintViolationException) { $this->conflict(); }
    }

    private function manifest(object $run): array
    {
        $manifest=json_decode($run->manifest,true,512,JSON_THROW_ON_ERROR);
        if (!is_array($manifest) || array_keys($manifest)!==LegacySourceInventory::TABLES || !hash_equals($run->snapshot_digest,hash('sha256',LegacySourceInventory::encode($manifest)))) $this->conflict();
        return $manifest;
    }

    public function batch(Scope $platform,LegacyMigrationApproval $approval,string $table,int $limit,#[SensitiveParameter] string $secret): bool
    {
        $platform->requirePlatform();
        if (!in_array($table,LegacySourceInventory::TABLES,true) || $limit<1 || $limit>500 || strlen($secret)<32) $this->conflict();
        return DB::transaction(function () use ($approval,$table,$limit,$secret): bool {
            $this->lockTarget($approval);
            $run=$this->run($approval,$secret);
            if (!$run) $this->conflict();
            $expected=$this->manifest($run)[$table];
            $query=DB::table('dea_legacy_checkpoints')->where('tenant_id',$approval->tenantId->value)->where('source_table',$table);
            $checkpoint=(clone $query)->lockForUpdate()->first();
            if (!$checkpoint) $this->conflict();
            if ($checkpoint->finished) return true;
            if ($run->state!=='pending') $this->conflict();
            $cursor=$checkpoint->cursor_json===null?null:json_decode($checkpoint->cursor_json,true,512,JSON_THROW_ON_ERROR);
            $count=(int)$checkpoint->mapped_count;$chain=$checkpoint->chain_digest;
            $rows=LegacySourceInventory::page($table,$expected['primary'],$cursor,$limit);
            foreach ($rows as $row) {
                [$key,$digest]=LegacySourceInventory::digest($table,$row,$expected['primary'],$secret);
                DB::table('dea_legacy_row_ownership')->insert(['source_table'=>$table,'source_key_digest'=>$key,'tenant_id'=>$approval->tenantId->value,'row_digest'=>$digest]);
                $count++;$chain=LegacySourceInventory::chain($chain,$key,$digest);$cursor=LegacySourceInventory::cursor($row,$expected['primary']);
            }
            $finished=count($rows)<$limit;
            if ($count>$expected['count'] || ($finished && ($count!==$expected['count'] || !hash_equals($expected['chain'],$chain)))) $this->conflict();
            $query->update(['cursor_json'=>$cursor===null?null:LegacySourceInventory::encode($cursor),'mapped_count'=>$count,'chain_digest'=>$chain,'finished'=>$finished]);
            return $finished;
        });
    }

    public function reconcile(Scope $platform,LegacyMigrationApproval $approval,#[SensitiveParameter] string $secret): array
    {
        $platform->requirePlatform();
        return DB::transaction(function () use ($platform,$approval,$secret): array {
            $this->lockTarget($approval);
            $run=$this->run($approval,$secret);
            if (!$run) $this->conflict();
            $manifest=$this->manifest($run);
            $snapshot=$this->dryRun($platform,$secret);
            if (!hash_equals($approval->snapshotDigest,$snapshot['digest'])) $this->conflict();
            foreach ($manifest as $table=>$expected) {
                $cp=DB::table('dea_legacy_checkpoints')->where('tenant_id',$approval->tenantId->value)->where('source_table',$table)->lockForUpdate()->first();
                if (!$cp || !$cp->finished || (int)$cp->mapped_count!==$expected['count'] || !hash_equals($cp->chain_digest,$expected['chain'])) $this->conflict();
                $mapping=DB::table('dea_legacy_row_ownership')->where('tenant_id',$approval->tenantId->value)->where('source_table',$table);
                if ($mapping->count()!==$expected['count']) $this->conflict();
                $cursor=null;
                do {
                    $page=LegacySourceInventory::page($table,$expected['primary'],$cursor,250);
                    foreach ($page as $row) {
                        [$key,$digest]=LegacySourceInventory::digest($table,$row,$expected['primary'],$secret);
                        $stored=(clone $mapping)->where('source_key_digest',$key)->value('row_digest');
                        if (!is_string($stored) || !hash_equals($digest,$stored)) $this->conflict();
                        $cursor=LegacySourceInventory::cursor($row,$expected['primary']);
                    }
                } while (count($page)===250);
            }
            if ($run->state==='pending') DB::table('dea_legacy_migrations')->where('tenant_id',$approval->tenantId->value)->where('state','pending')->update(['state'=>'reconciled','reconciled_at'=>TenantRows::stamp($this->clock->now())]);
            return $snapshot;
        });
    }
}
