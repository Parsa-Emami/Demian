<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('dea_platform_operators',function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('login',64)->unique();
            $table->string('password_hash',255);
            $table->text('public_key');
            $table->boolean('enabled');
            $table->unsignedBigInteger('revision');
        });
        Schema::create('dea_platform_sessions',function (Blueprint $table) {
            $table->string('token_digest',64)->primary();
            $table->uuid('operator_id');
            $table->unsignedBigInteger('operator_revision');
            $table->string('issued_at',27);
            $table->string('expires_at',27);
            $table->string('revoked_at',27)->nullable();
            $table->foreign('operator_id','dea_platform_session_op_fk')->references('id')->on('dea_platform_operators')->restrictOnDelete()->restrictOnUpdate();
        });
        Schema::create('dea_platform_challenges',function (Blueprint $table) {
            $table->string('id',64)->primary();
            $table->string('session_digest',64);
            $table->uuid('tenant_id');
            $table->unsignedBigInteger('tenant_revision');
            $table->string('reason_digest',64);
            $table->string('issued_at',27);
            $table->string('expires_at',27);
            $table->string('consumed_at',27)->nullable();
            $table->foreign('session_digest','dea_platform_challenge_session_fk')->references('token_digest')->on('dea_platform_sessions')->restrictOnDelete()->restrictOnUpdate();
            $table->foreign('tenant_id','dea_platform_challenge_tenant_fk')->references('id')->on('dea_tenants')->restrictOnDelete()->restrictOnUpdate();
        });
        Schema::create('dea_platform_support_grants',function (Blueprint $table) {
            $table->string('token_digest',64)->primary();
            $table->string('session_digest',64);
            $table->string('challenge_id',64)->unique();
            $table->uuid('tenant_id');
            $table->unsignedBigInteger('tenant_revision');
            $table->string('reason_digest',64);
            $table->string('issued_at',27);
            $table->string('expires_at',27);
            $table->string('revoked_at',27)->nullable();
            $table->foreign('session_digest','dea_support_session_fk')->references('token_digest')->on('dea_platform_sessions')->restrictOnDelete()->restrictOnUpdate();
            $table->foreign('challenge_id','dea_support_challenge_fk')->references('id')->on('dea_platform_challenges')->restrictOnDelete()->restrictOnUpdate();
            $table->foreign('tenant_id','dea_support_tenant_fk')->references('id')->on('dea_tenants')->restrictOnDelete()->restrictOnUpdate();
        });
        Schema::create('dea_platform_audit',function (Blueprint $table) {
            $table->bigIncrements('id');
            $table->uuid('operator_id');
            $table->uuid('tenant_id')->nullable();
            $table->string('action',40);
            $table->string('reason_digest',64)->nullable();
            $table->string('occurred_at',27);
            $table->foreign('operator_id','dea_platform_audit_op_fk')->references('id')->on('dea_platform_operators')->restrictOnDelete()->restrictOnUpdate();
            $table->foreign('tenant_id','dea_platform_audit_tenant_fk')->references('id')->on('dea_tenants')->restrictOnDelete()->restrictOnUpdate();
            $table->index(['operator_id','id'],'dea_platform_audit_op_idx');
        });
    }

    public function down(): void
    {
        if (DB::table('dea_platform_audit')->exists() || DB::table('dea_platform_support_grants')->exists() || DB::table('dea_platform_challenges')->exists() || DB::table('dea_platform_sessions')->exists() || DB::table('dea_platform_operators')->exists()) throw new RuntimeException('Refusing to remove populated platform control tables.');
        Schema::dropIfExists('dea_platform_audit');
        Schema::dropIfExists('dea_platform_support_grants');
        Schema::dropIfExists('dea_platform_challenges');
        Schema::dropIfExists('dea_platform_sessions');
        Schema::dropIfExists('dea_platform_operators');
    }
};
