<?php
declare(strict_types=1);
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('dea_organization_config_versions',function (Blueprint $table) {
            $table->uuid('tenant_id');
            $table->unsignedBigInteger('revision');
            $table->string('locale',16);
            $table->string('timezone',64);
            $table->boolean('staff_invitation_preview')->default(false);
            $table->boolean('competition_preview')->default(false);
            $table->boolean('report_preview')->default(false);
            $table->string('digest',64);
            $table->unsignedBigInteger('restored_from')->nullable();
            $table->enum('action',['baseline','update','rollback']);
            $table->uuid('actor_membership_id');
            $table->string('occurred_at',27);
            $table->primary(['tenant_id','revision']);
            $table->foreign('tenant_id','dea_config_tenant_fk')->references('id')->on('dea_tenants')->restrictOnDelete()->restrictOnUpdate();
            $table->foreign(['tenant_id','actor_membership_id'],'dea_config_actor_fk')->references(['tenant_id','id'])->on('dea_staff_memberships')->restrictOnDelete()->restrictOnUpdate();
            $table->foreign(['tenant_id','restored_from'],'dea_config_restore_fk')->references(['tenant_id','revision'])->on('dea_organization_config_versions')->restrictOnDelete()->restrictOnUpdate();
        });
    }
    public function down(): void
    {
        if (DB::table('dea_organization_config_versions')->exists()) throw new RuntimeException('Preserve configuration history.');
        Schema::dropIfExists('dea_organization_config_versions');
    }
};
