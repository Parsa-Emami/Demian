<?php
declare(strict_types=1);
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
return new class extends Migration {
    public function up(): void
    {
        Schema::create('dea_staff_invitations',function (Blueprint $table) {
            $table->uuid('tenant_id');
            $table->uuid('membership_id');
            $table->uuid('issuer_membership_id');
            $table->unsignedBigInteger('issuer_revision');
            $table->unsignedBigInteger('membership_revision');
            $table->unsignedBigInteger('tenant_revision');
            $table->unsignedBigInteger('identity_revision');
            $table->unsignedBigInteger('branch_revision')->nullable();
            $table->string('host',253);
            $table->string('host_verified_at',27);
            $table->string('secret_digest',64)->unique();
            $table->enum('state',['pending','accepted','cancelled']);
            $table->string('issued_at',27);
            $table->string('expires_at',27);
            $table->string('finished_at',27)->nullable();
            $table->primary(['tenant_id','membership_id']);
            $table->foreign(['tenant_id','membership_id'],'dea_invitation_target_fk')->references(['tenant_id','id'])->on('dea_staff_memberships')->restrictOnDelete()->restrictOnUpdate();
            $table->foreign(['tenant_id','issuer_membership_id'],'dea_invitation_issuer_fk')->references(['tenant_id','id'])->on('dea_staff_memberships')->restrictOnDelete()->restrictOnUpdate();
        });
    }
    public function down(): void
    {
        if (DB::table('dea_staff_invitations')->exists()) throw new RuntimeException('Preserve invitation history.');
        Schema::dropIfExists('dea_staff_invitations');
    }
};
