<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('dea_cashier_branch_links',function (Blueprint $t) {
            $t->uuid('tenant_id');$t->uuid('branch_id');
            $t->string('legacy_branch',40)->unique();$t->string('evidence_digest',64);
            $t->primary(['tenant_id','branch_id']);
            $t->foreign(['tenant_id','branch_id'],'dea_cbl_branch_fk')->references(['tenant_id','id'])->on('dea_branches')->restrictOnDelete()->restrictOnUpdate();
        });
        Schema::create('dea_cashier_membership_links',function (Blueprint $t) {
            $t->uuid('tenant_id');$t->uuid('membership_id');$t->uuid('branch_id');
            $t->unsignedBigInteger('legacy_cashier_id')->unique();$t->string('evidence_digest',64);
            $t->primary(['tenant_id','membership_id']);
            $t->unique(['tenant_id','membership_id','branch_id'],'dea_cml_scope_unique');
            $t->foreign(['tenant_id','membership_id'],'dea_cml_member_fk')->references(['tenant_id','id'])->on('dea_staff_memberships')->restrictOnDelete()->restrictOnUpdate();
            $t->foreign(['tenant_id','branch_id'],'dea_cml_branch_fk')->references(['tenant_id','branch_id'])->on('dea_cashier_branch_links')->restrictOnDelete()->restrictOnUpdate();
            $t->foreign('legacy_cashier_id','dea_cml_cashier_fk')->references('id')->on('arcade_cashier_staff')->restrictOnDelete()->restrictOnUpdate();
        });
        Schema::create('dea_cashier_coupon_links',function (Blueprint $t) {
            $t->unsignedBigInteger('coupon_id')->primary();$t->uuid('tenant_id');$t->uuid('branch_id');$t->string('evidence_digest',64);
            $t->unique(['coupon_id','tenant_id','branch_id'],'dea_ccl_scope_unique');
            $t->foreign('coupon_id','dea_ccl_coupon_fk')->references('id')->on('arcade_coupons')->restrictOnDelete()->restrictOnUpdate();
            $t->foreign(['tenant_id','branch_id'],'dea_ccl_branch_fk')->references(['tenant_id','branch_id'])->on('dea_cashier_branch_links')->restrictOnDelete()->restrictOnUpdate();
        });
        Schema::create('dea_cashier_receipt_links',function (Blueprint $t) {
            $t->unsignedBigInteger('receipt_id')->primary();$t->uuid('tenant_id');$t->uuid('branch_id');$t->uuid('membership_id');
            $t->uuid('request_key')->unique();$t->unsignedBigInteger('coupon_id')->unique();
            $t->foreign('receipt_id','dea_crl_receipt_fk')->references('id')->on('arcade_coupon_redemptions')->restrictOnDelete()->restrictOnUpdate();
            $t->foreign(['coupon_id','tenant_id','branch_id'],'dea_crl_coupon_fk')->references(['coupon_id','tenant_id','branch_id'])->on('dea_cashier_coupon_links')->restrictOnDelete()->restrictOnUpdate();
            $t->foreign(['tenant_id','branch_id'],'dea_crl_branch_fk')->references(['tenant_id','branch_id'])->on('dea_cashier_branch_links')->restrictOnDelete()->restrictOnUpdate();
            $t->foreign(['tenant_id','membership_id','branch_id'],'dea_crl_member_fk')->references(['tenant_id','membership_id','branch_id'])->on('dea_cashier_membership_links')->restrictOnDelete()->restrictOnUpdate();
        });
    }
    public function down(): void
    {
        foreach (['dea_cashier_receipt_links','dea_cashier_coupon_links','dea_cashier_membership_links','dea_cashier_branch_links'] as $table) if (DB::table($table)->exists()) throw new RuntimeException('Refusing to remove populated cashier bridge evidence.');
        foreach (['dea_cashier_receipt_links','dea_cashier_coupon_links','dea_cashier_membership_links','dea_cashier_branch_links'] as $table) Schema::dropIfExists($table);
    }
};
