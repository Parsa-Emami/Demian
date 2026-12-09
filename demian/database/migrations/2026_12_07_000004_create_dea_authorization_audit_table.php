<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('dea_authorization_audit',function (Blueprint $table) {
            $table->bigIncrements('id');
            $table->uuid('tenant_id');
            $table->uuid('actor_staff_id');
            $table->uuid('actor_membership_id');
            $table->string('actor_role',32);
            $table->string('permission',64);
            $table->uuid('resource_id');
            $table->unsignedBigInteger('resource_revision');
            $table->string('occurred_at',27);
            $table->foreign(['tenant_id','actor_membership_id'],'dea_auth_audit_member_fk')->references(['tenant_id','id'])->on('dea_staff_memberships')->restrictOnDelete()->restrictOnUpdate();
            $table->index(['tenant_id','id'],'dea_auth_audit_scope_idx');
        });
    }

    public function down(): void
    {
        if (DB::table('dea_authorization_audit')->exists()) throw new RuntimeException('Refusing to remove populated authorization audit.');
        Schema::dropIfExists('dea_authorization_audit');
    }
};
