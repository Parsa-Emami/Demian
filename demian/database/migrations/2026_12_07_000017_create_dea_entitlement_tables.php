<?php
declare(strict_types=1);
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('dea_plan_feature_policies',function(Blueprint $table){
            $table->string('code',40);
            $table->unsignedBigInteger('version');
            $table->string('terms_digest',64);
            $table->boolean('reports_read')->default(false);
            $table->boolean('competition_manage')->default(false);
            $table->boolean('staff_invite')->default(false);
            $table->string('policy_digest',64);
            $table->string('published_at',27);
            $table->primary(['code','version']);
            $table->foreign(['code','version'],'dea_feature_policy_version_fk')->references(['code','version'])->on('dea_commercial_plan_versions')->restrictOnDelete()->restrictOnUpdate();
        });
        Schema::create('dea_entitlement_decisions',function(Blueprint $table){
            $table->bigIncrements('id');
            $table->uuid('tenant_id');
            $table->uuid('actor_membership_id');
            $table->string('feature',40);
            $table->boolean('allowed');
            $table->string('reason',40);
            $table->unsignedBigInteger('tenant_revision');
            $table->unsignedBigInteger('membership_revision');
            $table->unsignedBigInteger('subscription_revision')->nullable();
            $table->unsignedBigInteger('assignment_revision')->nullable();
            $table->string('plan_code',40)->nullable();
            $table->unsignedBigInteger('plan_version')->nullable();
            $table->string('policy_digest',64)->nullable();
            $table->string('occurred_at',27);
            $table->foreign(['tenant_id','actor_membership_id'],'dea_entitlement_actor_fk')->references(['tenant_id','id'])->on('dea_staff_memberships')->restrictOnDelete()->restrictOnUpdate();
            $table->index(['tenant_id','id'],'dea_entitlement_tenant_idx');
        });
    }
    public function down(): void
    {
        if (DB::table('dea_entitlement_decisions')->exists() || DB::table('dea_plan_feature_policies')->exists()) throw new RuntimeException('Preserve entitlement history.');
        Schema::dropIfExists('dea_entitlement_decisions');
        Schema::dropIfExists('dea_plan_feature_policies');
    }
};
