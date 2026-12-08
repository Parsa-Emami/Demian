<?php
declare(strict_types=1);
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('dea_brand_versions',function(Blueprint $t){
            $t->uuid('tenant_id');$t->unsignedBigInteger('revision');$t->text('tokens_json');$t->enum('action',['update','rollback']);
            $t->unsignedBigInteger('restored_from')->nullable();$t->uuid('actor_membership_id');$t->string('occurred_at',27);
            $t->string('previous_digest',64)->nullable();$t->string('digest',64);
            $t->primary(['tenant_id','revision']);
            $t->foreign('tenant_id','dea_brand_tenant_fk')->references('id')->on('dea_tenants')->restrictOnDelete()->restrictOnUpdate();
        });
    }
    public function down(): void
    {
        if (DB::table('dea_brand_versions')->exists()) throw new RuntimeException('Preserve brand revision history.');
        Schema::dropIfExists('dea_brand_versions');
    }
};
