<?php
declare(strict_types=1);
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    private const INDEXES=[
        'dea_native_runs'=>['dea43_run_window_idx'=>['tenant_id','state','started_at']],
        'dea_native_seals'=>['dea43_seal_window_idx'=>['tenant_id','sealed_at']],
        'dea_native_coupons'=>['dea43_coupon_window_idx'=>['tenant_id','issued_at']],
        'dea_native_receipts'=>['dea43_receipt_window_idx'=>['tenant_id','redeemed_at']],
    ];
    public function up(): void
    {
        foreach (self::INDEXES as $table=>$indexes) Schema::table($table,function(Blueprint $t) use ($indexes){foreach ($indexes as $name=>$columns) $t->index($columns,$name);});
    }
    public function down(): void
    {
        foreach (self::INDEXES as $table=>$indexes) Schema::table($table,function(Blueprint $t) use ($indexes){foreach ($indexes as $name=>$columns) $t->dropIndex($name);});
    }
};
