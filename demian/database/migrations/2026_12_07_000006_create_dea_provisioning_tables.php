<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('dea_provisioning',function (Blueprint $table) {
            $table->uuid('tenant_id')->primary();
            $table->string('plan_digest',64);
            $table->uuid('owner_id');
            $table->uuid('owner_membership_id');
            $table->uuid('branch_id');
            $table->string('branch_name',160);
            $table->string('host',253)->unique();
            $table->string('locale',16);
            $table->string('timezone',64);
            $table->unsignedInteger('configuration_version');
            $table->boolean('financial_enabled')->default(false);
            $table->string('approval_digest',64)->nullable();
            $table->string('approval_checked_at',27)->nullable();
            $table->foreign('tenant_id','dea_provision_tenant_fk')->references('id')->on('dea_tenants')->restrictOnDelete()->restrictOnUpdate();
            $table->foreign('owner_id','dea_provision_owner_fk')->references('id')->on('dea_identities')->restrictOnDelete()->restrictOnUpdate();
        });
        Schema::create('dea_provisioning_audit',function (Blueprint $table) {
            $table->uuid('tenant_id');
            $table->unsignedBigInteger('revision');
            $table->enum('action',['prepared','activated','suspended','resumed']);
            $table->string('evidence_digest',64)->nullable();
            $table->string('occurred_at',27);
            $table->primary(['tenant_id','revision']);
            $table->foreign('tenant_id','dea_provision_audit_tenant_fk')->references('id')->on('dea_tenants')->restrictOnDelete()->restrictOnUpdate();
        });
    }

    public function down(): void
    {
        if (DB::table('dea_provisioning_audit')->exists() || DB::table('dea_provisioning')->exists()) throw new RuntimeException('Refusing to remove populated provisioning tables.');
        Schema::dropIfExists('dea_provisioning_audit');
        Schema::dropIfExists('dea_provisioning');
    }
};
