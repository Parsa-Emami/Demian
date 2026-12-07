<?php
declare(strict_types=1);
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('dea_commercial_plans',function(Blueprint $table){
            $table->string('code',40)->primary();
            $table->unsignedBigInteger('current_version');
            $table->enum('state',['active','retired']);
            $table->string('created_at',27);
            $table->string('changed_at',27);
        });
        Schema::create('dea_commercial_plan_versions',function(Blueprint $table){
            $table->string('code',40);
            $table->unsignedBigInteger('version');
            $table->string('currency',3);
            $table->unsignedBigInteger('price_minor');
            $table->unsignedTinyInteger('minor_digits');
            $table->enum('interval',['month','year']);
            $table->string('published_at',27);
            $table->string('terms_digest',64);
            $table->primary(['code','version']);
            $table->foreign('code','dea_plan_version_code_fk')->references('code')->on('dea_commercial_plans')->restrictOnDelete()->restrictOnUpdate();
        });
        Schema::create('dea_commercial_plan_audit',function(Blueprint $table){
            $table->string('code',40);
            $table->unsignedBigInteger('sequence');
            $table->enum('action',['publish','retire']);
            $table->unsignedBigInteger('version');
            $table->string('occurred_at',27);
            $table->primary(['code','sequence']);
            $table->foreign(['code','version'],'dea_plan_audit_version_fk')->references(['code','version'])->on('dea_commercial_plan_versions')->restrictOnDelete()->restrictOnUpdate();
        });
        Schema::create('dea_tenant_plan_assignments',function(Blueprint $table){
            $table->uuid('tenant_id');
            $table->unsignedBigInteger('revision');
            $table->uuid('request_id');
            $table->string('code',40);
            $table->unsignedBigInteger('version');
            $table->unsignedBigInteger('subscription_revision');
            $table->string('assigned_at',27);
            $table->string('terms_digest',64);
            $table->string('request_digest',64);
            $table->primary(['tenant_id','revision']);
            $table->unique(['tenant_id','request_id'],'dea_plan_assignment_request_uq');
            $table->foreign('tenant_id','dea_plan_assignment_subscription_fk')->references('tenant_id')->on('dea_subscriptions')->restrictOnDelete()->restrictOnUpdate();
            $table->foreign(['code','version'],'dea_plan_assignment_version_fk')->references(['code','version'])->on('dea_commercial_plan_versions')->restrictOnDelete()->restrictOnUpdate();
        });
    }
    public function down(): void
    {
        foreach (['dea_tenant_plan_assignments','dea_commercial_plan_audit','dea_commercial_plan_versions','dea_commercial_plans'] as $name) {
            if (DB::table($name)->exists()) throw new RuntimeException('Preserve commercial plan history.');
        }
        Schema::dropIfExists('dea_tenant_plan_assignments');
        Schema::dropIfExists('dea_commercial_plan_audit');
        Schema::dropIfExists('dea_commercial_plan_versions');
        Schema::dropIfExists('dea_commercial_plans');
    }
};
