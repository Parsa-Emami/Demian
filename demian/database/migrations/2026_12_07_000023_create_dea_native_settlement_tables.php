<?php
declare(strict_types=1);
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('dea_native_calendars',function(Blueprint $t){
            $t->uuid('tenant_id');$t->uuid('competition_id');
            $t->string('claimed_at',27);
            $t->primary(['tenant_id','competition_id']);
            $t->foreign(['tenant_id','competition_id'],'dea_native_calendar_owner_fk')->references(['tenant_id','id'])->on('dea_competitions')->restrictOnDelete();
        });
        Schema::create('dea_native_seals',function(Blueprint $t){
            $t->uuid('tenant_id');$t->uuid('competition_id');$t->uuid('branch_id');
            $t->unsignedBigInteger('branch_revision');$t->unsignedBigInteger('tenant_revision');
            $t->unsignedBigInteger('budget_minor');$t->unsignedBigInteger('reward_minor');$t->string('currency',3);
            $t->unsignedInteger('run_count');$t->unsignedInteger('winner_count');$t->unsignedBigInteger('issued_minor');
            $t->text('rank_snapshot');$t->string('source_digest',64);$t->string('seal_digest',64);$t->string('sealed_at',27);
            $t->primary(['tenant_id','competition_id']);
            $t->foreign(['tenant_id','competition_id'],'dea_native_seal_calendar_fk')->references(['tenant_id','id'])->on('dea_competitions')->restrictOnDelete();
            $t->foreign(['tenant_id','branch_id'],'dea_native_seal_branch_fk')->references(['tenant_id','id'])->on('dea_branches')->restrictOnDelete();
        });
        Schema::create('dea_native_winners',function(Blueprint $t){
            $t->uuid('tenant_id');$t->uuid('competition_id');$t->uuid('membership_id');$t->uuid('run_id');
            $t->unsignedInteger('rank');$t->unsignedInteger('score');$t->unsignedBigInteger('amount_minor');
            $t->primary(['tenant_id','competition_id','membership_id']);
            $t->unique(['tenant_id','competition_id','rank'],'dea_native_winner_rank_uq');
            $t->foreign(['tenant_id','competition_id'],'dea_native_winner_seal_fk')->references(['tenant_id','competition_id'])->on('dea_native_seals')->restrictOnDelete();
            $t->foreign(['tenant_id','run_id'],'dea_native_winner_run_fk')->references(['tenant_id','id'])->on('dea_native_runs')->restrictOnDelete();
            $t->foreign(['tenant_id','membership_id'],'dea_native_winner_player_fk')->references(['tenant_id','membership_id'])->on('dea_native_players')->restrictOnDelete();
        });
        Schema::create('dea_native_coupons',function(Blueprint $t){
            $t->uuid('tenant_id');$t->uuid('id');$t->uuid('competition_id');$t->uuid('membership_id');$t->uuid('branch_id');
            $t->unsignedBigInteger('branch_revision');$t->unsignedBigInteger('amount_minor');$t->string('currency',3);
            $t->string('issued_at',27);$t->string('expires_at',27);$t->string('terms_digest',64);
            $t->primary(['tenant_id','id']);
            $t->unique(['tenant_id','competition_id','membership_id'],'dea_native_coupon_winner_uq');
            $t->foreign(['tenant_id','competition_id','membership_id'],'dea_native_coupon_winner_fk')->references(['tenant_id','competition_id','membership_id'])->on('dea_native_winners')->restrictOnDelete();
            $t->foreign(['tenant_id','branch_id'],'dea_native_coupon_branch_fk')->references(['tenant_id','id'])->on('dea_branches')->restrictOnDelete();
        });
        Schema::create('dea_native_receipts',function(Blueprint $t){
            $t->uuid('tenant_id');$t->uuid('id');$t->uuid('coupon_id');$t->uuid('branch_id');$t->uuid('cashier_membership_id');
            $t->uuid('request_id');$t->unsignedBigInteger('subtotal_minor');$t->unsignedBigInteger('discount_minor');$t->string('currency',3);
            $t->string('redeemed_at',27);$t->string('receipt_digest',64);
            $t->primary(['tenant_id','id']);$t->unique(['tenant_id','coupon_id'],'dea_native_receipt_coupon_uq');
            $t->unique(['tenant_id','request_id'],'dea_native_receipt_request_uq');
            $t->foreign(['tenant_id','coupon_id'],'dea_native_receipt_coupon_fk')->references(['tenant_id','id'])->on('dea_native_coupons')->restrictOnDelete();
            $t->foreign(['tenant_id','branch_id'],'dea_native_receipt_branch_fk')->references(['tenant_id','id'])->on('dea_branches')->restrictOnDelete();
            $t->foreign(['tenant_id','cashier_membership_id'],'dea_native_receipt_cashier_fk')->references(['tenant_id','id'])->on('dea_staff_memberships')->restrictOnDelete();
        });
    }
    public function down(): void
    {
        foreach (['dea_native_receipts','dea_native_coupons','dea_native_winners','dea_native_seals','dea_native_calendars'] as $t) if (DB::table($t)->exists()) throw new RuntimeException('Preserve native settlement history.');
        foreach (['dea_native_receipts','dea_native_coupons','dea_native_winners','dea_native_seals','dea_native_calendars'] as $t) Schema::dropIfExists($t);
    }
};
