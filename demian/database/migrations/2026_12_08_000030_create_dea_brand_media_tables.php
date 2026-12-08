<?php
declare(strict_types=1);
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
return new class extends Migration {
    public function up(): void
    {
        Schema::create('dea_brand_media',function(Blueprint $t){
            $t->uuid('tenant_id');$t->uuid('id');$t->string('sha256',64);$t->string('rights_digest',64);
            $t->unsignedInteger('width');$t->unsignedInteger('height');$t->unsignedInteger('size_bytes');$t->longText('bytes_base64');
            $t->enum('state',['pending','approved','revoked']);$t->string('review_digest',64)->nullable();$t->string('created_at',27);$t->string('changed_at',27);$t->uuid('actor_membership_id');$t->string('record_digest',64);
            $t->primary(['tenant_id','id']);$t->foreign('tenant_id','dea_brand_media_tenant_fk')->references('id')->on('dea_tenants')->restrictOnDelete()->restrictOnUpdate();
        });
        Schema::create('dea_brand_media_reviews',function(Blueprint $t){
            $t->uuid('tenant_id');$t->uuid('asset_id');$t->enum('state',['approved','revoked']);$t->string('review_digest',64);$t->string('occurred_at',27);
            $t->primary(['tenant_id','asset_id','state']);$t->foreign(['tenant_id','asset_id'],'dea_media_review_asset_fk')->references(['tenant_id','id'])->on('dea_brand_media')->restrictOnDelete()->restrictOnUpdate();
        });
        Schema::create('dea_brand_media_versions',function(Blueprint $t){
            $t->uuid('tenant_id');$t->unsignedBigInteger('revision');$t->unsignedBigInteger('brand_revision');$t->uuid('asset_id')->nullable();$t->string('font',32);$t->uuid('actor_membership_id');$t->string('occurred_at',27);$t->string('previous_digest',64)->nullable();$t->string('digest',64);
            $t->primary(['tenant_id','revision']);$t->foreign('tenant_id','dea_media_version_tenant_fk')->references('id')->on('dea_tenants')->restrictOnDelete()->restrictOnUpdate();
            $t->foreign(['tenant_id','asset_id'],'dea_media_version_asset_fk')->references(['tenant_id','id'])->on('dea_brand_media')->restrictOnDelete()->restrictOnUpdate();
        });
    }
    public function down(): void
    {
        foreach (['dea_brand_media_versions','dea_brand_media_reviews','dea_brand_media'] as $table) if (DB::table($table)->exists()) throw new RuntimeException('Preserve brand media evidence.');
        Schema::dropIfExists('dea_brand_media_versions');Schema::dropIfExists('dea_brand_media_reviews');Schema::dropIfExists('dea_brand_media');
    }
};
