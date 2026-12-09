<?php
declare(strict_types=1);
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('dea_usage_buckets',function(Blueprint $table){
            $table->uuid('tenant_id');
            $table->unsignedBigInteger('assignment_revision');
            $table->unsignedSmallInteger('period_index');
            $table->string('feature',40);
            $table->string('starts_at',27);
            $table->string('ends_at',27);
            $table->unsignedInteger('units')->default(0);
            $table->unsignedInteger('event_count')->default(0);
            $table->primary(['tenant_id','assignment_revision','period_index','feature'],'dea_usage_bucket_pk');
            $table->foreign(['tenant_id','assignment_revision'],'dea_usage_bucket_assignment_fk')->references(['tenant_id','revision'])->on('dea_tenant_plan_assignments')->restrictOnDelete()->restrictOnUpdate();
        });
        Schema::create('dea_usage_events',function(Blueprint $table){
            $table->uuid('tenant_id');
            $table->uuid('event_id');
            $table->uuid('actor_membership_id');
            $table->unsignedBigInteger('assignment_revision');
            $table->unsignedBigInteger('subscription_revision');
            $table->unsignedSmallInteger('period_index');
            $table->string('feature',40);
            $table->unsignedInteger('units');
            $table->string('occurred_at',27);
            $table->string('event_digest',64);
            $table->primary(['tenant_id','event_id']);
            $table->index(['tenant_id','assignment_revision','period_index','feature'],'dea_usage_event_bucket_idx');
            $table->foreign(['tenant_id','assignment_revision','period_index','feature'],'dea_usage_event_bucket_fk')->references(['tenant_id','assignment_revision','period_index','feature'])->on('dea_usage_buckets')->restrictOnDelete()->restrictOnUpdate();
            $table->foreign(['tenant_id','actor_membership_id'],'dea_usage_event_actor_fk')->references(['tenant_id','id'])->on('dea_staff_memberships')->restrictOnDelete()->restrictOnUpdate();
        });
    }
    public function down(): void
    {
        if (DB::table('dea_usage_events')->exists() || DB::table('dea_usage_buckets')->exists()) throw new RuntimeException('Preserve usage accounting history.');
        Schema::dropIfExists('dea_usage_events');
        Schema::dropIfExists('dea_usage_buckets');
    }
};
