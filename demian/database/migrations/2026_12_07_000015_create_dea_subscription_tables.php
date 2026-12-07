<?php
declare(strict_types=1);
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('dea_subscriptions',function(Blueprint $table){
            $table->uuid('tenant_id')->primary();
            $table->enum('state',['trial','active','grace','suspended','cancelled']);
            $table->unsignedBigInteger('revision');
            $table->string('created_at',27);
            $table->string('changed_at',27);
            $table->string('trial_ends_at',27);
            $table->string('period_ends_at',27)->nullable();
            $table->string('grace_ends_at',27)->nullable();
            $table->foreign('tenant_id','dea_subscription_tenant_fk')->references('id')->on('dea_tenants')->restrictOnDelete()->restrictOnUpdate();
        });
        Schema::create('dea_subscription_commands',function(Blueprint $table){
            $table->uuid('tenant_id');
            $table->uuid('request_id');
            $table->string('action',24);
            $table->string('request_digest',64);
            $table->unsignedBigInteger('expected_revision');
            $table->unsignedBigInteger('result_revision');
            $table->json('result_snapshot');
            $table->string('result_digest',64);
            $table->string('occurred_at',27);
            $table->primary(['tenant_id','request_id']);
            $table->index(['tenant_id','result_revision'],'dea_subscription_command_revision_idx');
            $table->foreign('tenant_id','dea_subscription_command_fk')->references('tenant_id')->on('dea_subscriptions')->restrictOnDelete()->restrictOnUpdate();
        });
    }
    public function down(): void
    {
        if (DB::table('dea_subscription_commands')->exists() || DB::table('dea_subscriptions')->exists()) throw new RuntimeException('Preserve subscription lifecycle history.');
        Schema::dropIfExists('dea_subscription_commands');
        Schema::dropIfExists('dea_subscriptions');
    }
};
