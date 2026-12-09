<?php
declare(strict_types=1);
namespace App\Infrastructure\Tenancy;

use App\Application\Tenancy\ContextDenied;
use App\Application\Tenancy\LegacyCutoverManifest;
use App\Application\Tenancy\LegacyMigrationApproval;
use Domain\Shared\Clock;
use Domain\Tenancy\Scope;
use Illuminate\Support\Facades\DB;
use SensitiveParameter;

final readonly class LegacyCutoverRehearsal
{
    public function __construct(private DatabaseLegacyMigration $migration,private Clock $clock) {}

    private function gate(Scope $platform,#[SensitiveParameter] string $secret): void
    {
        $platform->requirePlatform();
        if (!app()->environment('testing') || config('dea-cutover.rehearsal_enabled')!==true || strlen($secret)<32) throw new ContextDenied();
    }

    private function lock(LegacyCutoverManifest $m): void
    {
        $tenant=DB::table('dea_tenants')->where('id',$m->tenant->value)->where('state','suspended')->lockForUpdate()->first();
        if (!$tenant || (int)$tenant->revision!==$m->tenantRevision) throw new ContextDenied();
    }

    private function commitment(LegacyCutoverManifest $m,#[SensitiveParameter] string $secret): string
    {
        return hash_hmac('sha256','dea-cutover-v1|'.$m->digest(),$secret);
    }

    private function query(LegacyCutoverManifest $m): \Illuminate\Database\Query\Builder
    {
        return DB::table('dea_cutover_rehearsals')->where('tenant_id',$m->tenant->value);
    }

    private function record(LegacyCutoverManifest $m,#[SensitiveParameter] string $secret): ?object
    {
        $row=$this->query($m)->lockForUpdate()->first();
        if ($row && ((int)$row->dataset_slot!==1 || (int)$row->tenant_revision!==$m->tenantRevision || !hash_equals($row->manifest_digest,$m->digest()) || !hash_equals($row->key_commitment,$this->commitment($m,$secret)) || $row->manifest!==LegacySourceInventory::encode($m->snapshot()) || (int)$row->revision<1 || !in_array($row->state,['dry_run_passed','mapping','reconciled','aborted'],true) || (($row->state==='reconciled')!==($row->reconciliation_digest!==null)))) throw new ContextDenied();
        return $row;
    }

    private function approval(LegacyCutoverManifest $m,object $row): LegacyMigrationApproval
    {
        return new LegacyMigrationApproval($m->tenant,$m->tenantRevision,$m->sourceDigest,$m->ownershipEvidence,$m->backupEvidence,TenantRows::parseTimestamp($row->created_at));
    }

    private function validateSource(Scope $platform,LegacyCutoverManifest $m,#[SensitiveParameter] string $secret): array
    {
        $actual=$this->migration->dryRun($platform,$secret);
        $declarations=$m->snapshot()['tables'];
        if (!hash_equals($m->sourceDigest,$actual['digest']) || array_keys($declarations)!==LegacySourceInventory::TABLES) throw new ContextDenied();
        foreach ($actual['tables'] as $name=>$table) {
            $d=$declarations[$name];
            if ($d['count']!==$table['count'] || !hash_equals($d['chain'],$table['chain'])) throw new ContextDenied();
            foreach ($table['money'] as $key=>$amount) if (str_ends_with($key,':UNCLASSIFIED') && $amount!=='0') throw new ContextDenied();
        }
        return $actual;
    }

    /** Read only, does not create ownership, copy data, or authorize a cutover. */
    public function dryRun(Scope $platform,LegacyCutoverManifest $m,#[SensitiveParameter] string $secret): array
    {
        $this->gate($platform,$secret);
        return DB::transaction(function() use ($platform,$m,$secret): array {
            $this->lock($m);
            $snapshot=$this->validateSource($platform,$m,$secret);
            return ['manifest_digest'=>$m->digest(),'source_digest'=>$snapshot['digest'],'table_count'=>count($snapshot['tables']),'row_count'=>array_sum(array_column($snapshot['tables'],'count')),'production_authorized'=>false,'ownership_approved'=>false];
        },3);
    }

    public function prepare(Scope $platform,LegacyCutoverManifest $m,#[SensitiveParameter] string $secret): void
    {
        $this->gate($platform,$secret);
        DB::transaction(function() use ($platform,$m,$secret): void {
            $this->lock($m);
            $row=$this->record($m,$secret);
            if ($row) {
                if ($row->state==='aborted') throw new ContextDenied();
                $this->validateSource($platform,$m,$secret);
                return;
            }
            if (DB::table('dea_legacy_migrations')->exists() || DB::table('dea_cutover_rehearsals')->exists()) throw new ContextDenied();
            $this->validateSource($platform,$m,$secret);
            $at=TenantRows::stamp($this->clock->now());
            DB::table('dea_cutover_rehearsals')->insert(['tenant_id'=>$m->tenant->value,'dataset_slot'=>1,'tenant_revision'=>$m->tenantRevision,'manifest_digest'=>$m->digest(),'manifest'=>LegacySourceInventory::encode($m->snapshot()),'key_commitment'=>$this->commitment($m,$secret),'state'=>'dry_run_passed','revision'=>1,'created_at'=>$at,'changed_at'=>$at,'reconciliation_digest'=>null]);
        },3);
    }

    private function advance(LegacyCutoverManifest $m,object $row,string $state,?string $digest=null): void
    {
        $at=TenantRows::stamp($this->clock->now());
        if ($at<$row->changed_at || $this->query($m)->where('revision',$row->revision)->update(['revision'=>(int)$row->revision+1,'state'=>$state,'changed_at'=>$at,'reconciliation_digest'=>$digest])!==1) throw new ContextDenied();
    }

    /** Persist source ownership fingerprints, never transfer credentials or mutate the source. */
    public function batch(Scope $platform,LegacyCutoverManifest $m,string $table,int $limit,#[SensitiveParameter] string $secret): bool
    {
        $this->gate($platform,$secret);
        if (!in_array($table,LegacySourceInventory::TABLES,true) || $limit<1 || $limit>500) throw new ContextDenied();
        return DB::transaction(function() use ($platform,$m,$table,$limit,$secret): bool {
            $this->lock($m);
            $row=$this->record($m,$secret);
            if (!$row || !in_array($row->state,['dry_run_passed','mapping'],true)) throw new ContextDenied();
            $approval=$this->approval($m,$row);
            if ($row->state==='dry_run_passed') {
                $this->validateSource($platform,$m,$secret);
                $this->migration->prepare($platform,$approval,$secret);
                $this->advance($m,$row,'mapping');
            }
            return $this->migration->batch($platform,$approval,$table,$limit,$secret);
        },3);
    }

    public function reconcile(Scope $platform,LegacyCutoverManifest $m,#[SensitiveParameter] string $secret): array
    {
        $this->gate($platform,$secret);
        return DB::transaction(function() use ($platform,$m,$secret): array {
            $this->lock($m);
            $row=$this->record($m,$secret);
            if (!$row || !in_array($row->state,['mapping','reconciled'],true)) throw new ContextDenied();
            $snapshot=$this->validateSource($platform,$m,$secret);
            $actual=$this->migration->reconcile($platform,$this->approval($m,$row),$secret);
            if ($actual!==$snapshot) throw new ContextDenied();
            $digest=hash_hmac('sha256','reconciled|'.$m->digest().'|'.$actual['digest'],$secret);
            if ($row->state==='reconciled') {
                if (!hash_equals($row->reconciliation_digest,$digest)) throw new ContextDenied();
            } else $this->advance($m,$row,'reconciled',$digest);
            return ['manifest_digest'=>$m->digest(),'source_digest'=>$actual['digest'],'reconciliation_digest'=>$digest,'rows'=>array_sum(array_column($actual['tables'],'count')),'production_authorized'=>false,'cutover_ready'=>false];
        },3);
    }

    /** Abort is terminal and preserves existing checkpoints; no destructive rollback. */
    public function abort(Scope $platform,LegacyCutoverManifest $m,#[SensitiveParameter] string $secret): void
    {
        $this->gate($platform,$secret);
        DB::transaction(function() use ($m,$secret): void {
            $this->lock($m);
            $row=$this->record($m,$secret);
            if (!$row || $row->state==='reconciled') throw new ContextDenied();
            if ($row->state!=='aborted') $this->advance($m,$row,'aborted');
        },3);
    }
}
