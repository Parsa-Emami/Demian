<?php
declare(strict_types=1);
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('dea_subscription_lifecycle_commands',function(Blueprint $t){
            $t->uuid('tenant_id');$t->uuid('request_id');$t->unsignedBigInteger('revision');$t->string('action',32);
            $t->string('request_digest',64);$t->longText('result_snapshot');$t->string('result_digest',64);$t->string('occurred_at',27);
            $t->primary(['tenant_id','request_id']);$t->unique(['tenant_id','revision'],'dea_sub_lifecycle_revision_uq');
            $t->foreign('tenant_id','dea_sub_lifecycle_tenant_fk')->references('id')->on('dea_tenants')->restrictOnDelete()->restrictOnUpdate();
        });
    }
    public function down(): void
    {
        if (DB::table('dea_subscription_lifecycle_commands')->exists()) throw new RuntimeException('Preserve subscription lifecycle receipts.');
        Schema::dropIfExists('dea_subscription_lifecycle_commands');
    }
};
