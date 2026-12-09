<?php
declare(strict_types=1);
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
return new class extends Migration {
    public function up(): void
    {
        Schema::create('dea_environment_versions',function(Blueprint $t){
            $t->uuid('tenant_id');$t->unsignedBigInteger('revision');$t->unsignedBigInteger('brand_revision');$t->text('profile_json');
            $t->uuid('asset_id')->nullable();$t->string('asset_sha',64)->nullable();$t->enum('action',['update','rollback']);
            $t->unsignedBigInteger('restored_from')->nullable();$t->uuid('actor_membership_id');$t->string('occurred_at',27);$t->string('previous_digest',64)->nullable();$t->string('digest',64);
            $t->primary(['tenant_id','revision']);$t->foreign('tenant_id','dea_env_tenant_fk')->references('id')->on('dea_tenants')->restrictOnDelete()->restrictOnUpdate();
            $t->foreign(['tenant_id','asset_id'],'dea_env_asset_fk')->references(['tenant_id','id'])->on('dea_brand_media')->restrictOnDelete()->restrictOnUpdate();
        });
    }
    public function down(): void
    {
        if (DB::table('dea_environment_versions')->exists()) throw new RuntimeException('Preserve environment revision evidence.');
        Schema::dropIfExists('dea_environment_versions');
    }
};
