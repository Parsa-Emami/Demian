<?php
declare(strict_types=1);
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('dea_native_players',function(Blueprint $t){
            $t->uuid('tenant_id');$t->uuid('membership_id');
            $t->string('display_name',32);$t->string('policy_version',40);
            $t->string('accepted_at',27);
            $t->primary(['tenant_id','membership_id']);
            $t->foreign(['tenant_id','membership_id'],'dea_native_player_member_fk')->references(['tenant_id','id'])->on('dea_player_memberships')->restrictOnDelete()->restrictOnUpdate();
        });
        Schema::create('dea_native_runs',function(Blueprint $t){
            $t->uuid('tenant_id');$t->uuid('id');$t->uuid('membership_id');$t->uuid('competition_id');$t->uuid('request_id');
            $t->unsignedBigInteger('tenant_revision');$t->unsignedBigInteger('identity_revision');
            $t->string('rules_version',40);$t->string('rules_digest',64);$t->string('character',40);
            $t->unsignedBigInteger('seed');$t->unsignedSmallInteger('width');$t->string('started_at',27);$t->string('expires_at',27);
            $t->string('start_digest',64);$t->enum('state',['started','verified']);$t->unsignedInteger('score')->nullable();$t->unsignedInteger('ticks')->nullable();
            $t->unsignedInteger('passed')->nullable();$t->string('completed_at',27)->nullable();$t->string('replay_digest',64)->nullable();
            $t->primary(['tenant_id','id']);$t->unique(['tenant_id','membership_id','request_id'],'dea_native_run_request_uq');
            $t->foreign(['tenant_id','membership_id'],'dea_native_run_player_fk')->references(['tenant_id','membership_id'])->on('dea_native_players')->restrictOnDelete()->restrictOnUpdate();
            $t->foreign(['tenant_id','competition_id'],'dea_native_run_calendar_fk')->references(['tenant_id','id'])->on('dea_competitions')->restrictOnDelete()->restrictOnUpdate();
        });
        Schema::create('dea_native_replays',function(Blueprint $t){
            $t->uuid('tenant_id');$t->uuid('run_id');$t->json('transitions');$t->string('digest',64);
            $t->primary(['tenant_id','run_id']);
            $t->foreign(['tenant_id','run_id'],'dea_native_replay_run_fk')->references(['tenant_id','id'])->on('dea_native_runs')->restrictOnDelete()->restrictOnUpdate();
        });
        Schema::create('dea_native_recovery',function(Blueprint $t){
            $t->string('token_digest',64)->primary();$t->uuid('tenant_id');$t->uuid('membership_id');
            $t->uuid('identity_id');$t->string('host',253);$t->string('host_verified_at',27);
            $t->unsignedBigInteger('tenant_revision');$t->unsignedBigInteger('identity_revision');
            $t->string('issued_at',27);$t->string('expires_at',27);$t->string('closed_at',27)->nullable();
            $t->foreign(['tenant_id','membership_id'],'dea_native_recovery_player_fk')->references(['tenant_id','membership_id'])->on('dea_native_players')->restrictOnDelete()->restrictOnUpdate();
            $t->index(['tenant_id','membership_id','closed_at'],'dea_native_recovery_scope_idx');
        });
    }
    public function down(): void
    {
        foreach (['dea_native_recovery','dea_native_replays','dea_native_runs','dea_native_players'] as $table) if (DB::table($table)->exists()) throw new RuntimeException('Preserve native player history.');
        foreach (['dea_native_recovery','dea_native_replays','dea_native_runs','dea_native_players'] as $table) Schema::dropIfExists($table);
    }
};
