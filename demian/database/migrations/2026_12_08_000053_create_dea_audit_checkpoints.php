<?php
declare(strict_types=1);
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    private function fields(Blueprint $t): void
    {
        $t->unsignedSmallInteger('sequence');$t->unsignedSmallInteger('row_count');
        $t->string('scope_ref',64);$t->string('head_digest',64);$t->string('previous_seal',64);$t->string('seal',64);$t->string('created_at',27);
    }

    public function up(): void
    {
        Schema::create('dea_tenant_audit_checkpoints',function(Blueprint $t){
            $t->uuid('tenant_id');$this->fields($t);
            $t->primary(['tenant_id','sequence'],'dea53_tenant_checkpoint_pk');
            $t->foreign('tenant_id','dea53_checkpoint_tenant_fk')->references('id')->on('dea_tenants')->restrictOnDelete()->restrictOnUpdate();
        });
        Schema::create('dea_platform_audit_checkpoints',function(Blueprint $t){
            $this->fields($t);$t->primary('sequence');
        });
        Schema::create('dea_platform_audit_checkpoint_lock',function(Blueprint $t){$t->unsignedTinyInteger('id')->primary();});
        DB::table('dea_platform_audit_checkpoint_lock')->insert(['id'=>1]);
    }

    public function down(): void
    {
        foreach (['dea_tenant_audit_checkpoints','dea_platform_audit_checkpoints'] as $table) if (DB::table($table)->exists()) throw new RuntimeException('Preserve populated audit checkpoints.');
        Schema::dropIfExists('dea_platform_audit_checkpoint_lock');Schema::dropIfExists('dea_platform_audit_checkpoints');Schema::dropIfExists('dea_tenant_audit_checkpoints');
    }
};
