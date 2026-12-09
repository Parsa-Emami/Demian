<?php
declare(strict_types=1);
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('dea_usage_rating_policies',function(Blueprint $table){
            $table->string('code',40);
            $table->unsignedBigInteger('version');
            $table->string('feature',40);
            $table->string('terms_digest',64);
            $table->string('currency',3);
            $table->unsignedInteger('numerator');
            $table->unsignedSmallInteger('denominator');
            $table->string('policy_digest',64);
            $table->string('published_at',27);
            $table->primary(['code','version','feature'],'dea_rating_policy_pk');
            $table->foreign(['code','version'],'dea_rating_version_fk')->references(['code','version'])->on('dea_commercial_plan_versions')->restrictOnDelete()->restrictOnUpdate();
        });
        Schema::create('dea_ledger_journals',function(Blueprint $table){
            $table->uuid('tenant_id');
            $table->uuid('id');
            $table->uuid('request_id');
            $table->enum('kind',['usage_charge','reversal']);
            $table->uuid('source_event_id');
            $table->uuid('reverses_id')->nullable();
            $table->string('currency',3);
            $table->unsignedBigInteger('amount_minor');
            $table->string('rating_digest',64);
            $table->string('source_digest',64);
            $table->string('request_digest',64);
            $table->string('journal_digest',64);
            $table->string('posted_at',27);
            $table->primary(['tenant_id','id']);
            $table->unique(['tenant_id','request_id'],'dea_ledger_request_uq');
            $table->unique(['tenant_id','source_event_id','kind'],'dea_ledger_source_kind_uq');
            $table->unique(['tenant_id','reverses_id'],'dea_ledger_reverse_uq');
            $table->foreign(['tenant_id','source_event_id'],'dea_ledger_event_fk')->references(['tenant_id','event_id'])->on('dea_usage_events')->restrictOnDelete()->restrictOnUpdate();
            $table->foreign(['tenant_id','reverses_id'],'dea_ledger_reverse_fk')->references(['tenant_id','id'])->on('dea_ledger_journals')->restrictOnDelete()->restrictOnUpdate();
        });
        Schema::create('dea_ledger_lines',function(Blueprint $table){
            $table->uuid('tenant_id');
            $table->uuid('journal_id');
            $table->unsignedTinyInteger('line_no');
            $table->string('account',40);
            $table->enum('side',['debit','credit']);
            $table->unsignedBigInteger('amount_minor');
            $table->string('currency',3);
            $table->primary(['tenant_id','journal_id','line_no']);
            $table->foreign(['tenant_id','journal_id'],'dea_ledger_line_journal_fk')->references(['tenant_id','id'])->on('dea_ledger_journals')->restrictOnDelete()->restrictOnUpdate();
        });
    }
    public function down(): void
    {
        if (DB::table('dea_ledger_lines')->exists() || DB::table('dea_ledger_journals')->exists() || DB::table('dea_usage_rating_policies')->exists()) throw new RuntimeException('Preserve financial accounting history.');
        Schema::dropIfExists('dea_ledger_lines');
        Schema::dropIfExists('dea_ledger_journals');
        Schema::dropIfExists('dea_usage_rating_policies');
    }
};
