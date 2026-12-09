<?php
declare(strict_types=1);
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
return new class extends Migration {
    public function up(): void
    {
        Schema::create('dea_character_pack_reviews',function(Blueprint $t){
            $t->uuid('tenant_id');$t->string('slug',32);$t->unsignedBigInteger('revision');$t->string('pack_digest',64);$t->string('rights_digest',64);$t->string('art_review_digest',64);
            $t->enum('state',['approved','revoked']);$t->string('occurred_at',27);$t->string('previous_digest',64)->nullable();$t->string('digest',64);
            $t->primary(['tenant_id','slug','revision']);$t->foreign('tenant_id','dea_char_reviews_tenant_fk')->references('id')->on('dea_tenants')->restrictOnDelete()->restrictOnUpdate();
        });
        Schema::create('dea_character_catalog_versions',function(Blueprint $t){
            $t->uuid('tenant_id');$t->unsignedBigInteger('revision');$t->unsignedBigInteger('brand_revision');$t->unsignedBigInteger('environment_revision');$t->text('entries_json');$t->unsignedBigInteger('restored_from')->nullable();
            $t->uuid('actor_membership_id');$t->string('occurred_at',27);$t->string('previous_digest',64)->nullable();$t->string('digest',64);
            $t->primary(['tenant_id','revision']);$t->foreign('tenant_id','dea_char_catalog_tenant_fk')->references('id')->on('dea_tenants')->restrictOnDelete()->restrictOnUpdate();
        });
    }
    public function down(): void
    {
        if (DB::table('dea_character_catalog_versions')->exists() || DB::table('dea_character_pack_reviews')->exists()) throw new RuntimeException('Preserve character catalog and review evidence.');
        Schema::dropIfExists('dea_character_catalog_versions');Schema::dropIfExists('dea_character_pack_reviews');
    }
};
