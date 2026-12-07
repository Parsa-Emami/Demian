<?php
declare(strict_types=1);
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('dea_player_enrollments',function(Blueprint $t){
            $t->string('token_digest',64)->primary();
            $t->uuid('tenant_id');$t->uuid('membership_id');$t->uuid('identity_id');
            $t->string('host',253);$t->string('host_verified_at',27);
            $t->unsignedBigInteger('tenant_revision');$t->unsignedBigInteger('identity_revision');
            $t->string('issued_at',27);$t->string('expires_at',27);$t->string('closed_at',27)->nullable();
            $t->foreign(['tenant_id','membership_id'])->references(['tenant_id','id'])->on('dea_player_memberships')->restrictOnDelete()->restrictOnUpdate();
            $t->foreign('identity_id')->references('id')->on('dea_identities')->restrictOnDelete()->restrictOnUpdate();
            $t->index(['tenant_id','membership_id','closed_at']);
        });
        Schema::create('dea_player_sessions',function(Blueprint $t){
            $t->string('token_digest',64)->primary();
            $t->uuid('tenant_id');$t->uuid('membership_id');$t->uuid('identity_id');
            $t->string('host',253);$t->string('host_verified_at',27);
            $t->unsignedBigInteger('tenant_revision');$t->unsignedBigInteger('identity_revision');
            $t->string('issued_at',27);$t->string('expires_at',27);$t->string('closed_at',27)->nullable();
            $t->foreign(['tenant_id','membership_id'])->references(['tenant_id','id'])->on('dea_player_memberships')->restrictOnDelete()->restrictOnUpdate();
            $t->foreign('identity_id')->references('id')->on('dea_identities')->restrictOnDelete()->restrictOnUpdate();
            $t->index(['tenant_id','membership_id','closed_at']);
        });
        Schema::create('dea_player_qr_challenges',function(Blueprint $t){
            $t->string('token_digest',64)->primary();
            $t->uuid('tenant_id');$t->uuid('membership_id');$t->uuid('branch_id');
            $t->unsignedBigInteger('tenant_revision');$t->unsignedBigInteger('branch_revision');
            $t->string('session_digest',64);$t->string('issued_at',27);$t->string('expires_at',27);$t->string('consumed_at',27)->nullable();
            $t->foreign(['tenant_id','membership_id'])->references(['tenant_id','id'])->on('dea_player_memberships')->restrictOnDelete()->restrictOnUpdate();
            $t->foreign(['tenant_id','branch_id'])->references(['tenant_id','id'])->on('dea_branches')->restrictOnDelete()->restrictOnUpdate();
            $t->foreign('session_digest')->references('token_digest')->on('dea_player_sessions')->restrictOnDelete()->restrictOnUpdate();
        });
    }
    public function down(): void
    {
        foreach (['dea_player_qr_challenges','dea_player_sessions','dea_player_enrollments'] as $name) if (DB::table($name)->exists()) throw new RuntimeException('Preserve player access history.');
        foreach (['dea_player_qr_challenges','dea_player_sessions','dea_player_enrollments'] as $name) Schema::dropIfExists($name);
    }
};
