<?php
declare(strict_types=1);
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('dea_pos_connections',function(Blueprint $t){
            $t->string('connection_id',32)->primary();$t->uuid('tenant_id');$t->uuid('branch_id');$t->string('binding_digest',64);$t->string('created_at',27);
            $t->unique(['tenant_id','branch_id','connection_id'],'dea49_pos_conn_scope_uq');
            $t->foreign(['tenant_id','branch_id'],'dea49_pos_conn_branch_fk')->references(['tenant_id','id'])->on('dea_branches')->restrictOnDelete();
        });
        Schema::create('dea_pos_receipts',function(Blueprint $t){
            $t->uuid('tenant_id');$t->uuid('branch_id');$t->string('connection_id',32);$t->string('receipt_ref',64);$t->string('binding_digest',64);
            $t->unsignedBigInteger('tenant_revision');$t->unsignedBigInteger('branch_revision');$t->string('currency',3);$t->unsignedBigInteger('gross_minor');$t->unsignedBigInteger('discount_minor');$t->string('sold_at',27);$t->uuid('native_receipt_id')->nullable();
            $t->primary(['tenant_id','branch_id','connection_id','receipt_ref'],'dea49_pos_receipt_pk');
            $t->unique(['tenant_id','native_receipt_id'],'dea49_pos_native_uq');
            $t->foreign(['tenant_id','branch_id','connection_id'],'dea49_pos_conn_fk')->references(['tenant_id','branch_id','connection_id'])->on('dea_pos_connections')->restrictOnDelete();
            $t->foreign(['tenant_id','native_receipt_id'],'dea49_pos_native_fk')->references(['tenant_id','id'])->on('dea_native_receipts')->restrictOnDelete();
        });
        Schema::create('dea_pos_events',function(Blueprint $t){
            $t->uuid('tenant_id');$t->uuid('branch_id');$t->string('connection_id',32);$t->string('event_ref',64);$t->string('receipt_ref',64);$t->unsignedSmallInteger('sequence');$t->string('kind',8);$t->unsignedBigInteger('adjustment_minor');$t->string('occurred_at',27);$t->string('received_at',27);$t->string('key_id',32);$t->string('binding_digest',64);$t->string('payload_digest',64);
            $t->primary(['tenant_id','branch_id','connection_id','event_ref'],'dea49_pos_event_pk');
            $t->unique(['tenant_id','branch_id','connection_id','receipt_ref','sequence'],'dea49_pos_sequence_uq');
            $t->foreign(['tenant_id','branch_id','connection_id','receipt_ref'],'dea49_pos_receipt_fk')->references(['tenant_id','branch_id','connection_id','receipt_ref'])->on('dea_pos_receipts')->restrictOnDelete();
        });
    }

    public function down(): void
    {
        foreach (['dea_pos_events','dea_pos_receipts','dea_pos_connections'] as $table) if (DB::table($table)->exists()) throw new RuntimeException('Preserve POS import evidence.');
        Schema::dropIfExists('dea_pos_events');Schema::dropIfExists('dea_pos_receipts');Schema::dropIfExists('dea_pos_connections');
    }
};
