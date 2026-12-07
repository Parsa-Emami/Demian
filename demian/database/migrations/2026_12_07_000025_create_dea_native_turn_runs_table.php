<?php
declare(strict_types=1);
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('dea_native_turn_runs',function(Blueprint $t){
            $t->uuid('tenant_id');$t->uuid('id');$t->uuid('membership_id');$t->uuid('request_id');
            $t->unsignedBigInteger('tenant_revision');$t->unsignedBigInteger('identity_revision');
            $t->string('game_id',40);$t->boolean('gameplay');$t->string('rules_version',40);$t->enum('proof_kind',['actions','frames']);
            $t->string('rules_digest',64);$t->unsignedBigInteger('seed');
            $t->string('started_at',27);$t->string('expires_at',27);$t->string('start_digest',64);
            $t->enum('state',['started','verified']);$t->unsignedInteger('score')->nullable();$t->unsignedInteger('ticks')->nullable();$t->unsignedInteger('passed')->nullable();
            $t->longText('proof_json')->nullable();$t->string('replay_digest',64)->nullable();$t->string('completed_at',27)->nullable();
            $t->primary(['tenant_id','id']);$t->unique(['tenant_id','membership_id','request_id'],'dea_native_turn_request_uq');
            $t->foreign(['tenant_id','membership_id'],'dea_native_turn_player_fk')->references(['tenant_id','membership_id'])->on('dea_native_players')->restrictOnDelete()->restrictOnUpdate();
        });
    }
    public function down(): void
    {
        if (DB::table('dea_native_turn_runs')->exists()) throw new RuntimeException('Preserve native verification evidence.');
        Schema::dropIfExists('dea_native_turn_runs');
    }
};
