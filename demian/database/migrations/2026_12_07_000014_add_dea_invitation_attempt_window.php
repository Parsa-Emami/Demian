<?php
declare(strict_types=1);
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('dea_staff_invitations',function (Blueprint $table) {
            $table->string('attempt_window_at',27)->nullable();
            $table->unsignedSmallInteger('attempt_count')->default(0);
        });
    }
    public function down(): void
    {
        if (DB::table('dea_staff_invitations')->whereNotNull('attempt_window_at')->exists()) throw new RuntimeException('Preserve invitation attempt history.');
        Schema::table('dea_staff_invitations',function (Blueprint $table) {
            $table->dropColumn(['attempt_window_at','attempt_count']);
        });
    }
};
