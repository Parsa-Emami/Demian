<?php
declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('dea_competitions',function(Blueprint $table){
            $table->string('clock_version',32)->default('utc-window-v1');
            $table->text('clock_terms')->nullable();
            $table->string('clock_digest',64)->nullable();
        });
    }
    public function down(): void
    {
        if (DB::table('dea_competitions')->where('clock_version','!=','utc-window-v1')->orWhereNotNull('clock_terms')->orWhereNotNull('clock_digest')->exists()) throw new RuntimeException('Preserve frozen competition clock history.');
        Schema::table('dea_competitions',fn(Blueprint $table)=>$table->dropColumn(['clock_version','clock_terms','clock_digest']));
    }
};
