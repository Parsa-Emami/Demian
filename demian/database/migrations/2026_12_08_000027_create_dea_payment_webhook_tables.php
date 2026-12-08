<?php
declare(strict_types=1);
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('dea_payment_webhook_events',function(Blueprint $t){
            $t->uuid('tenant_id');$t->string('event_id',36);$t->uuid('intent_id');$t->unsignedInteger('sequence');
            $t->enum('outcome',['accepted','rejected']);$t->string('reference_digest',64);$t->string('payload_digest',64);
            $t->enum('disposition',['queued','stale']);$t->string('received_at',27);
            $t->primary(['tenant_id','event_id']);$t->unique('event_id','dea_webhook_global_event_uq');
            $t->unique(['tenant_id','intent_id','sequence'],'dea_webhook_sequence_uq');
            $t->foreign(['tenant_id','intent_id'],'dea_webhook_intent_fk')->references(['tenant_id','id'])->on('dea_payment_intents')->restrictOnDelete()->restrictOnUpdate();
        });
        Schema::create('dea_payment_webhook_outbox',function(Blueprint $t){
            $t->uuid('tenant_id');$t->string('event_id',36);$t->enum('state',['pending']);$t->string('created_at',27);
            $t->primary(['tenant_id','event_id']);
            $t->foreign(['tenant_id','event_id'],'dea_webhook_outbox_event_fk')->references(['tenant_id','event_id'])->on('dea_payment_webhook_events')->restrictOnDelete()->restrictOnUpdate();
        });
    }
    public function down(): void
    {
        if (DB::table('dea_payment_webhook_events')->exists() || DB::table('dea_payment_webhook_outbox')->exists()) throw new RuntimeException('Preserve webhook evidence.');
        Schema::dropIfExists('dea_payment_webhook_outbox');Schema::dropIfExists('dea_payment_webhook_events');
    }
};
