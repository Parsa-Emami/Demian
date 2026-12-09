<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('dea_tenants', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('name',160);
            $table->enum('state',['pending','active','suspended','archived']);
            $table->unsignedBigInteger('revision');
            $table->string('created_at',27);
            $table->string('changed_at',27);
        });
        Schema::create('dea_branches', function (Blueprint $table) {
            $table->uuid('tenant_id');
            $table->uuid('id');
            $table->string('name',160);
            $table->enum('state',['pending','active','suspended','archived']);
            $table->unsignedBigInteger('revision');
            $table->string('created_at',27);
            $table->string('changed_at',27);
            $table->primary(['tenant_id','id']);
            $table->foreign('tenant_id','dea_branch_tenant_fk')->references('id')->on('dea_tenants')->restrictOnDelete()->restrictOnUpdate();
        });
        Schema::create('dea_staff_memberships', function (Blueprint $table) {
            $table->uuid('tenant_id');
            $table->uuid('id');
            $table->uuid('staff_id');
            $table->enum('role',['organization_owner','organization_admin','branch_manager','cashier']);
            $table->uuid('branch_id')->nullable();
            $table->string('scope_key',36)->storedAs("coalesce(branch_id, 'organization')");
            $table->enum('state',['invited','active','suspended','revoked']);
            $table->unsignedBigInteger('revision');
            $table->string('created_at',27);
            $table->string('changed_at',27);
            $table->primary(['tenant_id','id']);
            $table->unique(['tenant_id','staff_id','role','scope_key'],'dea_membership_identity_unique');
            $table->foreign('tenant_id','dea_member_tenant_fk')->references('id')->on('dea_tenants')->restrictOnDelete()->restrictOnUpdate();
            $table->foreign(['tenant_id','branch_id'],'dea_member_branch_fk')->references(['tenant_id','id'])->on('dea_branches')->restrictOnDelete()->restrictOnUpdate();
        });
    }

    public function down(): void
    {
        if (DB::table('dea_staff_memberships')->exists() || DB::table('dea_branches')->exists() || DB::table('dea_tenants')->exists()) {
            throw new RuntimeException('Refusing to remove populated tenancy foundation tables.');
        }
        Schema::dropIfExists('dea_staff_memberships');
        Schema::dropIfExists('dea_branches');
        Schema::dropIfExists('dea_tenants');
    }
};
