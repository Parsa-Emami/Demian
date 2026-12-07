<?php
declare(strict_types=1);
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('dea_cutover_rehearsals',function(Blueprint $t){
            $t->uuid('tenant_id')->primary();
            $t->unsignedTinyInteger('dataset_slot')->unique();
            $t->unsignedBigInteger('tenant_revision');
            $t->string('manifest_digest',64)->unique();
            $t->longText('manifest');
            $t->string('key_commitment',64);
            $t->enum('state',['dry_run_passed','mapping','reconciled','aborted']);
            $t->unsignedBigInteger('revision');
            $t->string('created_at',27);
            $t->string('changed_at',27);
            $t->string('reconciliation_digest',64)->nullable();
            $t->foreign('tenant_id','dea_cutover_rehearsal_tenant_fk')->references('id')->on('dea_tenants')->restrictOnDelete()->restrictOnUpdate();
        });
    }
    public function down(): void
    {
        if (DB::table('dea_cutover_rehearsals')->exists()) throw new RuntimeException('Preserve cutover rehearsal evidence.');
        Schema::dropIfExists('dea_cutover_rehearsals');
    }
};
