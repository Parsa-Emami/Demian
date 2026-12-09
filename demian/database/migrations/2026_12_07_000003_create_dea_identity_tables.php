<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('dea_identities',function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->enum('kind',['staff','player']);
            $table->string('login',64)->nullable()->unique();
            $table->string('password_hash',255)->nullable();
            $table->boolean('enabled')->default(true);
            $table->unsignedBigInteger('revision');
        });
        Schema::create('dea_player_memberships',function (Blueprint $table) {
            $table->uuid('tenant_id');
            $table->uuid('id');
            $table->uuid('identity_id');
            $table->enum('state',['active','revoked']);
            $table->primary(['tenant_id','id']);
            $table->unique(['tenant_id','identity_id'],'dea_player_identity_unique');
            $table->foreign('tenant_id','dea_player_tenant_fk')->references('id')->on('dea_tenants')->restrictOnDelete()->restrictOnUpdate();
            $table->foreign('identity_id','dea_player_identity_fk')->references('id')->on('dea_identities')->restrictOnDelete()->restrictOnUpdate();
        });
        Schema::create('dea_staff_sessions',function (Blueprint $table) {
            $table->string('token_digest',64)->primary();
            $table->uuid('tenant_id');
            $table->uuid('staff_id');
            $table->uuid('membership_id');
            $table->string('host',253);
            $table->unsignedBigInteger('membership_revision');
            $table->unsignedBigInteger('identity_revision');
            $table->string('host_verified_at',27);
            $table->unsignedBigInteger('tenant_revision');
            $table->unsignedBigInteger('branch_revision')->nullable();
            $table->string('issued_at',27);
            $table->string('expires_at',27);
            $table->string('revoked_at',27)->nullable();
            $table->foreign('staff_id','dea_session_identity_fk')->references('id')->on('dea_identities')->restrictOnDelete()->restrictOnUpdate();
            $table->foreign(['tenant_id','membership_id'],'dea_session_member_fk')->references(['tenant_id','id'])->on('dea_staff_memberships')->restrictOnDelete()->restrictOnUpdate();
            $table->index(['tenant_id','staff_id'],'dea_session_staff_idx');
        });
    }

    public function down(): void
    {
        if (DB::table('dea_staff_sessions')->exists() || DB::table('dea_player_memberships')->exists() || DB::table('dea_identities')->exists()) {
            throw new RuntimeException('Refusing to remove populated identity tables.');
        }
        Schema::dropIfExists('dea_staff_sessions');
        Schema::dropIfExists('dea_player_memberships');
        Schema::dropIfExists('dea_identities');
    }
};
