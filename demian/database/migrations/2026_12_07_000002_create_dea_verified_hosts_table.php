<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('dea_verified_hosts',function (Blueprint $table) {
            $table->string('host',253)->primary();
            $table->uuid('tenant_id');
            $table->string('verified_at',27);
            $table->string('revoked_at',27)->nullable();
            $table->foreign('tenant_id','dea_host_tenant_fk')->references('id')->on('dea_tenants')->restrictOnDelete()->restrictOnUpdate();
        });
    }

    public function down(): void
    {
        if (DB::table('dea_verified_hosts')->exists()) throw new RuntimeException('Refusing to remove populated verified host table.');
        Schema::dropIfExists('dea_verified_hosts');
    }
};
