<?php
declare(strict_types=1);
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('dea_privacy_requests',function(Blueprint $t){
            $t->uuid('tenant_id');$t->uuid('id');$t->uuid('membership_id');$t->string('kind',16);$t->string('state',32);
            $t->unsignedInteger('revision');$t->string('created_at',27);$t->string('changed_at',27);$t->string('decision',32)->nullable();
            $t->primary(['tenant_id','id'],'dea54_request_pk');
            $t->foreign(['tenant_id','membership_id'],'dea54_request_member_fk')->references(['tenant_id','id'])->on('dea_player_memberships')->restrictOnDelete()->restrictOnUpdate();
            $t->index(['tenant_id','membership_id','kind'],'dea54_request_scope_idx');
        });
        Schema::create('dea_privacy_holds',function(Blueprint $t){
            $t->uuid('tenant_id');$t->uuid('id');$t->uuid('membership_id');$t->string('reason',32);$t->string('placed_at',27);$t->string('released_at',27)->nullable();
            $t->primary(['tenant_id','id'],'dea54_hold_pk');
            $t->foreign(['tenant_id','membership_id'],'dea54_hold_member_fk')->references(['tenant_id','id'])->on('dea_player_memberships')->restrictOnDelete()->restrictOnUpdate();
            $t->index(['tenant_id','membership_id','released_at'],'dea54_hold_scope_idx');
        });
    }
    public function down(): void
    {
        foreach (['dea_privacy_holds','dea_privacy_requests'] as $table) if (DB::table($table)->exists()) throw new RuntimeException('Preserve privacy decision evidence.');
        Schema::dropIfExists('dea_privacy_holds');Schema::dropIfExists('dea_privacy_requests');
    }
};
