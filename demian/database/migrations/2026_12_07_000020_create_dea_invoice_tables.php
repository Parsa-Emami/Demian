<?php
declare(strict_types=1);
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('dea_invoice_profiles',function(Blueprint $t){
            $t->uuid('tenant_id');
            $t->unsignedBigInteger('revision');
            $t->string('issuer_name',160);
            $t->string('customer_name',160);
            $t->string('jurisdiction',2);
            $t->string('tax_reference',80);
            $t->string('currency',3);
            $t->unsignedSmallInteger('tax_basis_points');
            $t->string('published_at',27);
            $t->string('profile_digest',64);
            $t->primary(['tenant_id','revision']);
            $t->foreign('tenant_id','dea_invoice_profile_tenant_fk')->references('id')->on('dea_tenants')->restrictOnDelete()->restrictOnUpdate();
        });
        Schema::create('dea_invoice_sequences',function(Blueprint $t){
            $t->uuid('tenant_id')->primary();
            $t->unsignedBigInteger('last_number');
            $t->foreign('tenant_id','dea_invoice_sequence_tenant_fk')->references('id')->on('dea_tenants')->restrictOnDelete()->restrictOnUpdate();
        });
        Schema::create('dea_invoices',function(Blueprint $t){
            $t->uuid('tenant_id');
            $t->uuid('id');
            $t->unsignedBigInteger('number');
            $t->enum('kind',['invoice','credit_note']);
            $t->uuid('corrects_id')->nullable();
            $t->unsignedBigInteger('profile_revision');
            $t->string('currency',3);
            $t->unsignedBigInteger('net_minor');
            $t->unsignedBigInteger('tax_minor');
            $t->unsignedBigInteger('total_minor');
            $t->string('finalized_at',27);
            $t->json('profile_snapshot');
            $t->string('request_digest',64);
            $t->string('document_digest',64);
            $t->primary(['tenant_id','id']);
            $t->unique(['tenant_id','number'],'dea_invoice_number_uq');
            $t->unique(['tenant_id','corrects_id'],'dea_invoice_correction_uq');
            $t->foreign(['tenant_id','profile_revision'],'dea_invoice_profile_fk')->references(['tenant_id','revision'])->on('dea_invoice_profiles')->restrictOnDelete()->restrictOnUpdate();
            $t->foreign(['tenant_id','corrects_id'],'dea_invoice_corrects_fk')->references(['tenant_id','id'])->on('dea_invoices')->restrictOnDelete()->restrictOnUpdate();
        });
        Schema::create('dea_invoice_lines',function(Blueprint $t){
            $t->uuid('tenant_id');
            $t->uuid('invoice_id');
            $t->unsignedSmallInteger('line_no');
            $t->uuid('journal_id');
            $t->string('journal_digest',64);
            $t->unsignedBigInteger('net_minor');
            $t->unsignedBigInteger('tax_minor');
            $t->unsignedBigInteger('total_minor');
            $t->primary(['tenant_id','invoice_id','line_no'],'dea_invoice_line_pk');
            $t->unique(['tenant_id','journal_id'],'dea_invoice_journal_uq');
            $t->foreign(['tenant_id','invoice_id'],'dea_invoice_line_document_fk')->references(['tenant_id','id'])->on('dea_invoices')->restrictOnDelete()->restrictOnUpdate();
            $t->foreign(['tenant_id','journal_id'],'dea_invoice_line_journal_fk')->references(['tenant_id','id'])->on('dea_ledger_journals')->restrictOnDelete()->restrictOnUpdate();
        });
    }
    public function down(): void
    {
        foreach (['dea_invoice_lines','dea_invoices','dea_invoice_sequences','dea_invoice_profiles'] as $name) if (DB::table($name)->exists()) throw new RuntimeException('Preserve invoice and numbering history.');
        Schema::dropIfExists('dea_invoice_lines');
        Schema::dropIfExists('dea_invoices');
        Schema::dropIfExists('dea_invoice_sequences');
        Schema::dropIfExists('dea_invoice_profiles');
    }
};
