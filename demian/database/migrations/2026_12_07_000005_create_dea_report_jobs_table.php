<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('dea_report_jobs',function (Blueprint $table) {
            $table->uuid('tenant_id');
            $table->uuid('id');
            $table->unsignedBigInteger('tenant_revision');
            $table->enum('state',['pending','completed','rejected']);
            $table->string('sha256',64)->nullable();
            $table->unsignedInteger('bytes')->nullable();
            $table->string('created_at',27);
            $table->string('finished_at',27)->nullable();
            $table->primary(['tenant_id','id']);
            $table->foreign('tenant_id','dea_report_job_tenant_fk')->references('id')->on('dea_tenants')->restrictOnDelete()->restrictOnUpdate();
            $table->index(['tenant_id','state'],'dea_report_job_state_idx');
        });
    }

    public function down(): void
    {
        if (DB::table('dea_report_jobs')->exists()) throw new RuntimeException('Refusing to remove populated report job table.');
        Schema::dropIfExists('dea_report_jobs');
    }
};
