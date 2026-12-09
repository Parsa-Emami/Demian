<?php
declare(strict_types=1);
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('dea_analytics_event_state',function(Blueprint $t){
            $t->uuid('tenant_id')->primary();$t->string('key_fingerprint',64);$t->string('first_observed_at',27);$t->string('purged_through',27)->nullable();
            $t->foreign('tenant_id','dea44_state_tenant_fk')->references('id')->on('dea_tenants')->restrictOnDelete();
        });
        Schema::create('dea_analytics_events',function(Blueprint $t){
            $t->uuid('tenant_id');$t->string('event_id',64);$t->unsignedSmallInteger('schema_version');$t->string('type',40);
            $t->unsignedBigInteger('tenant_revision');$t->string('occurred_at',27);$t->string('recorded_at',27);
            $t->string('subject_ref',64)->nullable();$t->uuid('branch_id')->nullable();$t->text('dimensions');$t->string('payload_digest',64);
            $t->primary(['tenant_id','event_id']);
            $t->foreign('tenant_id','dea44_event_tenant_fk')->references('tenant_id')->on('dea_analytics_event_state')->restrictOnDelete();
            $t->foreign(['tenant_id','branch_id'],'dea44_event_branch_fk')->references(['tenant_id','id'])->on('dea_branches')->restrictOnDelete();
            $t->index(['tenant_id','occurred_at','event_id'],'dea44_event_retention_idx');
            $t->index(['tenant_id','type','occurred_at'],'dea44_event_type_idx');
            $t->index(['tenant_id','subject_ref','occurred_at'],'dea44_event_subject_idx');
        });
    }
    public function down(): void
    {
        if (DB::table('dea_analytics_events')->exists() || DB::table('dea_analytics_event_state')->exists()) throw new RuntimeException('Preserve analytics event evidence.');
        Schema::dropIfExists('dea_analytics_events');Schema::dropIfExists('dea_analytics_event_state');
    }
};
