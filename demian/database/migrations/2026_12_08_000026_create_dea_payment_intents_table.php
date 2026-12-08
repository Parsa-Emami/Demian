<?php
declare(strict_types=1);
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('dea_payment_intents',function(Blueprint $t){
            $t->uuid('tenant_id');$t->uuid('id');$t->uuid('invoice_id');$t->enum('provider',['fake','sandbox']);
            $t->string('invoice_digest',64);$t->string('provider_key',64);$t->unsignedBigInteger('amount_minor');$t->string('currency',3);
            $t->enum('state',['unknown','accepted','rejected','quarantined']);$t->unsignedTinyInteger('attempts');
            $t->string('reference_digest',64)->nullable();$t->string('created_at',27);$t->string('updated_at',27);$t->string('row_digest',64);
            $t->primary(['tenant_id','id']);$t->unique(['tenant_id','invoice_id'],'dea_payment_invoice_uq');$t->unique('provider_key','dea_payment_provider_key_uq');
            $t->foreign(['tenant_id','invoice_id'],'dea_payment_invoice_fk')->references(['tenant_id','id'])->on('dea_invoices')->restrictOnDelete()->restrictOnUpdate();
        });
    }
    public function down(): void
    {
        if (DB::table('dea_payment_intents')->exists()) throw new RuntimeException('Preserve payment intent history.');
        Schema::dropIfExists('dea_payment_intents');
    }
};
