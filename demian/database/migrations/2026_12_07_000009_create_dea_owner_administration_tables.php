<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('dea_owner_settings',function (Blueprint $table) {
            $table->uuid('tenant_id')->primary();
            $table->string('locale',16);
            $table->string('timezone',64);
            $table->unsignedBigInteger('revision');
            $table->foreign('tenant_id','dea_owner_settings_tenant_fk')->references('id')->on('dea_tenants')->restrictOnDelete()->restrictOnUpdate();
        });
        Schema::create('dea_owner_transfers',function (Blueprint $table) {
            $table->uuid('tenant_id');
            $table->uuid('id');
            $table->unsignedBigInteger('tenant_revision');
            $table->uuid('source_membership_id');
            $table->unsignedBigInteger('source_revision');
            $table->uuid('target_membership_id');
            $table->unsignedBigInteger('target_revision');
            $table->string('issued_at',27);
            $table->string('expires_at',27);
            $table->enum('state',['pending','accepted','cancelled']);
            $table->string('finished_at',27)->nullable();
            $table->primary(['tenant_id','id']);
            $table->foreign(['tenant_id','source_membership_id'],'dea_transfer_source_fk')->references(['tenant_id','id'])->on('dea_staff_memberships')->restrictOnDelete()->restrictOnUpdate();
            $table->foreign(['tenant_id','target_membership_id'],'dea_transfer_target_fk')->references(['tenant_id','id'])->on('dea_staff_memberships')->restrictOnDelete()->restrictOnUpdate();
        });
    }

    public function down(): void
    {
        if (DB::table('dea_owner_transfers')->exists() || DB::table('dea_owner_settings')->exists()) throw new RuntimeException('Refusing to remove populated owner administration tables.');
        Schema::dropIfExists('dea_owner_transfers');
        Schema::dropIfExists('dea_owner_settings');
    }
};
