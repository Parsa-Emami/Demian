<?php
declare(strict_types=1);
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
return new class extends Migration {
    public function up(): void
    {
        Schema::create('dea_custom_domain_versions',function(Blueprint $t){
            $t->uuid('tenant_id');$t->string('host',253);$t->unsignedBigInteger('revision');$t->text('snapshot');$t->string('digest',64);
            $t->primary(['tenant_id','host','revision']);$t->foreign('tenant_id','dea_domain_versions_tenant_fk')->references('id')->on('dea_tenants')->restrictOnDelete()->restrictOnUpdate();
        });
    }
    public function down(): void
    {
        if (DB::table('dea_custom_domain_versions')->exists()) throw new RuntimeException('Preserve custom domain history and reservations.');
        Schema::dropIfExists('dea_custom_domain_versions');
    }
};
