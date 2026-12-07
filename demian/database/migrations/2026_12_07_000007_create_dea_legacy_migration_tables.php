<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('dea_legacy_migrations',function (Blueprint $table) {
            $table->uuid('tenant_id')->primary();
            $table->unsignedTinyInteger('dataset_slot')->unique();
            $table->string('key_commitment',64);
            $table->unsignedBigInteger('tenant_revision');
            $table->string('snapshot_digest',64);
            $table->string('ownership_evidence',64);
            $table->string('restore_evidence',64);
            $table->string('checked_at',27);
            $table->longText('manifest');
            $table->enum('state',['pending','reconciled']);
            $table->string('reconciled_at',27)->nullable();
            $table->foreign('tenant_id','dea_legacy_tenant_fk')->references('id')->on('dea_tenants')->restrictOnDelete()->restrictOnUpdate();
        });
        Schema::create('dea_legacy_checkpoints',function (Blueprint $table) {
            $table->uuid('tenant_id');
            $table->string('source_table',64);
            $table->text('cursor_json')->nullable();
            $table->unsignedBigInteger('mapped_count');
            $table->string('chain_digest',64);
            $table->boolean('finished')->default(false);
            $table->primary(['tenant_id','source_table']);
            $table->foreign('tenant_id','dea_checkpoint_run_fk')->references('tenant_id')->on('dea_legacy_migrations')->restrictOnDelete()->restrictOnUpdate();
        });
        Schema::create('dea_legacy_row_ownership',function (Blueprint $table) {
            $table->string('source_table',64);
            $table->string('source_key_digest',64);
            $table->uuid('tenant_id');
            $table->string('row_digest',64);
            $table->primary(['source_table','source_key_digest']);
            $table->foreign(['tenant_id','source_table'],'dea_legacy_row_checkpoint_fk')->references(['tenant_id','source_table'])->on('dea_legacy_checkpoints')->restrictOnDelete()->restrictOnUpdate();
        });
    }

    public function down(): void
    {
        if (DB::table('dea_legacy_row_ownership')->exists() || DB::table('dea_legacy_checkpoints')->exists() || DB::table('dea_legacy_migrations')->exists()) throw new RuntimeException('Refusing to remove populated legacy migration evidence.');
        Schema::dropIfExists('dea_legacy_row_ownership');
        Schema::dropIfExists('dea_legacy_checkpoints');
        Schema::dropIfExists('dea_legacy_migrations');
    }
};
