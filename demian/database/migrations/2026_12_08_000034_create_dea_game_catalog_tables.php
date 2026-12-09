<?php
declare(strict_types=1);
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
return new class extends Migration {
    public function up(): void
    {
        Schema::create('dea_plan_game_policies',function(Blueprint $t){
            $t->string('code',40);$t->unsignedBigInteger('version');$t->string('terms_digest',64);$t->text('games_json');$t->boolean('ranked_dino');$t->string('published_at',27);$t->string('digest',64);
            $t->primary(['code','version']);
            $t->foreign(['code','version'],'dea_game_policy_plan_fk')->references(['code','version'])->on('dea_commercial_plan_versions')->restrictOnDelete()->restrictOnUpdate();
        });
        Schema::create('dea_game_catalog_versions',function(Blueprint $t){
            $t->uuid('tenant_id');$t->unsignedBigInteger('revision');$t->unsignedBigInteger('assignment_revision');$t->string('policy_digest',64);$t->text('games_json');$t->unsignedBigInteger('restored_from')->nullable();$t->uuid('actor_membership_id');$t->string('occurred_at',27);$t->string('previous_digest',64)->nullable();$t->string('digest',64);
            $t->primary(['tenant_id','revision']);$t->foreign('tenant_id','dea_game_catalog_tenant_fk')->references('id')->on('dea_tenants')->restrictOnDelete()->restrictOnUpdate();
            $t->foreign(['tenant_id','assignment_revision'],'dea_game_catalog_assignment_fk')->references(['tenant_id','revision'])->on('dea_tenant_plan_assignments')->restrictOnDelete()->restrictOnUpdate();
        });
    }
    public function down(): void
    {
        if (DB::table('dea_game_catalog_versions')->exists() || DB::table('dea_plan_game_policies')->exists()) throw new RuntimeException('Preserve game availability evidence.');
        Schema::dropIfExists('dea_game_catalog_versions');Schema::dropIfExists('dea_plan_game_policies');
    }
};
