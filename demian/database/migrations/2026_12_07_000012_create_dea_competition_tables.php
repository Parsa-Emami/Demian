<?php
declare(strict_types=1);
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('dea_competitions',function (Blueprint $table) {
            $table->uuid('tenant_id');
            $table->uuid('id');
            $table->string('game_id',40);
            $table->string('rules_version',40);
            $table->string('starts_at',27);
            $table->string('ends_at',27);
            $table->string('currency',3);
            $table->unsignedBigInteger('budget_minor');
            $table->unsignedBigInteger('reward_minor');
            $table->unsignedBigInteger('reserved_minor')->default(0);
            $table->unsignedBigInteger('tenant_revision');
            $table->enum('state',['open','sealed']);
            $table->string('sealed_at',27)->nullable();
            $table->string('seal_digest',64)->nullable();
            $table->primary(['tenant_id','id']);
            $table->index(['tenant_id','game_id','starts_at'],'dea_comp_calendar_idx');
            $table->foreign('tenant_id','dea_comp_tenant_fk')->references('id')->on('dea_tenants')->restrictOnDelete()->restrictOnUpdate();
        });
        Schema::create('dea_competition_player_links',function (Blueprint $table) {
            $table->uuid('tenant_id');
            $table->uuid('membership_id');
            $table->uuid('legacy_player_id')->unique();
            $table->string('evidence_digest',64);
            $table->primary(['tenant_id','membership_id']);
            $table->foreign(['tenant_id','membership_id'],'dea_comp_player_member_fk')->references(['tenant_id','id'])->on('dea_player_memberships')->restrictOnDelete()->restrictOnUpdate();
            $table->foreign('legacy_player_id','dea_comp_player_legacy_fk')->references('id')->on('arcade_players')->restrictOnDelete()->restrictOnUpdate();
        });
        Schema::create('dea_competition_scores',function (Blueprint $table) {
            $table->uuid('tenant_id');
            $table->uuid('competition_id');
            $table->uuid('membership_id');
            $table->uuid('run_id')->unique();
            $table->unsignedInteger('score');
            $table->string('replay_hash',64);
            $table->string('rules_version',40);
            $table->string('achieved_at',27);
            $table->primary(['tenant_id','competition_id','run_id']);
            $table->foreign(['tenant_id','competition_id'],'dea_comp_score_calendar_fk')->references(['tenant_id','id'])->on('dea_competitions')->restrictOnDelete()->restrictOnUpdate();
            $table->foreign(['tenant_id','membership_id'],'dea_comp_score_member_fk')->references(['tenant_id','membership_id'])->on('dea_competition_player_links')->restrictOnDelete()->restrictOnUpdate();
            $table->foreign('run_id','dea_comp_score_run_fk')->references('id')->on('arcade_runs')->restrictOnDelete()->restrictOnUpdate();
            $table->index(['tenant_id','competition_id','membership_id'],'dea_comp_score_rank_idx');
        });
        Schema::create('dea_competition_reservations',function (Blueprint $table) {
            $table->uuid('tenant_id');
            $table->uuid('competition_id');
            $table->uuid('membership_id');
            $table->uuid('request_id');
            $table->unsignedBigInteger('amount_minor');
            $table->string('currency',3);
            $table->string('created_at',27);
            $table->primary(['tenant_id','competition_id','membership_id']);
            $table->unique(['tenant_id','competition_id','request_id'],'dea_comp_reservation_request_uq');
            $table->foreign(['tenant_id','competition_id'],'dea_comp_reservation_calendar_fk')->references(['tenant_id','id'])->on('dea_competitions')->restrictOnDelete()->restrictOnUpdate();
            $table->foreign(['tenant_id','membership_id'],'dea_comp_reservation_member_fk')->references(['tenant_id','membership_id'])->on('dea_competition_player_links')->restrictOnDelete()->restrictOnUpdate();
        });
    }
    public function down(): void
    {
        foreach (['dea_competition_reservations','dea_competition_scores','dea_competition_player_links','dea_competitions'] as $table) {
            if (DB::table($table)->exists()) throw new RuntimeException('Preserve competition history.');
        }
        Schema::dropIfExists('dea_competition_reservations');
        Schema::dropIfExists('dea_competition_scores');
        Schema::dropIfExists('dea_competition_player_links');
        Schema::dropIfExists('dea_competitions');
    }
};
