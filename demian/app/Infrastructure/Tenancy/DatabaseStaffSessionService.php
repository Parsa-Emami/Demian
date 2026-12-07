<?php

declare(strict_types=1);

namespace App\Infrastructure\Tenancy;

use App\Application\Tenancy\AuthenticatedStaff;
use App\Application\Tenancy\ContextDenied;
use App\Application\Tenancy\HostName;
use App\Application\Tenancy\ResolvedTenant;
use App\Application\Tenancy\StaffSessionGrant;
use App\Application\Tenancy\StaffSessionService;
use App\Application\Tenancy\TenantContextResolver;
use DateTimeImmutable;
use Domain\Shared\Clock;
use Domain\Tenancy\Staff\MembershipId;
use Domain\Tenancy\Staff\StaffId;
use Domain\Tenancy\TenantId;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;
use SensitiveParameter;

final readonly class DatabaseStaffSessionService implements StaffSessionService
{
    public function __construct(private TenantContextResolver $resolver,private Clock $clock) {}

    private function host(string $raw): HostName
    {
        try { return new HostName($raw); }
        catch (InvalidArgumentException) { throw new ContextDenied(); }
    }

    private function digest(#[SensitiveParameter] string $token): string
    {
        if (!preg_match('/\A[0-9a-f]{64}\z/D',$token)) throw new ContextDenied();
        return hash('sha256','dea-staff-session-v1|'.$token);
    }

    public function signIn(string $host,string $login,#[SensitiveParameter] string $password,MembershipId $membershipId): StaffSessionGrant
    {
        $h=$this->host($host);
        if (!DatabaseIdentityProvisioner::validLogin($login) || !DatabaseIdentityProvisioner::validPassword($password)) throw new ContextDenied();
        return DB::transaction(function () use ($h,$login,$password,$membershipId): StaffSessionGrant {
            $identity=DB::table('dea_identities')->where('login',$login)->where('kind','staff')->where('enabled',true)->lockForUpdate()->first();
            if (!$identity || $identity->login!==$login || !is_string($identity->password_hash) || !password_verify($password,$identity->password_hash)) throw new ContextDenied();
            $mapping=DB::table('dea_verified_hosts')->where('host',$h->value)->lockForUpdate()->first();
            if (!$mapping || $mapping->host!==$h->value || $mapping->revoked_at!==null) throw new ContextDenied();
            $tenantId=new TenantId($mapping->tenant_id);
            $row=DB::table('dea_staff_memberships')->where('tenant_id',$tenantId->value)->where('id',$membershipId->value)->where('staff_id',$identity->id)->first();
            if (!$row) throw new ContextDenied();
            $now=$this->clock->now();
            $expires=$now->modify('+8 hours');
            $actor=new AuthenticatedStaff($tenantId,new StaffId($identity->id),$membershipId,(int)$row->revision,$expires);
            $context=$this->resolver->establish($h->value,$actor);
            $token=bin2hex(random_bytes(32));
            DB::table('dea_staff_sessions')->insert(['token_digest'=>$this->digest($token),'tenant_id'=>$context->tenantId->value,'staff_id'=>$context->staffId->value,'membership_id'=>$context->membershipId->value,'host'=>$h->value,'membership_revision'=>$context->membershipRevision,'identity_revision'=>(int)$identity->revision,'host_verified_at'=>$mapping->verified_at,'tenant_revision'=>$context->tenantRevision,'branch_revision'=>$context->branchRevision,'issued_at'=>TenantRows::stamp($now),'expires_at'=>TenantRows::stamp($expires),'revoked_at'=>null]);
            return new StaffSessionGrant($token,$expires);
        });
    }

    private function current(HostName $host,string $digest): array
    {
        $row=DB::table('dea_staff_sessions')->where('token_digest',$digest)->where('host',$host->value)->lockForUpdate()->first();
        if (!$row || $row->host!==$host->value || $row->revoked_at!==null) throw new ContextDenied();
        $expires=TenantRows::parseTimestamp($row->expires_at);
        $issued=TenantRows::parseTimestamp($row->issued_at);
        $now=$this->clock->now();
        if ($expires<=$now || $issued>$now || $expires<=$issued) throw new ContextDenied();
        $identity=DB::table('dea_identities')->where('id',$row->staff_id)->where('kind','staff')->where('enabled',true)->lockForUpdate()->first();
        if (!$identity || (int)$identity->revision!==(int)$row->identity_revision) throw new ContextDenied();
        $mapping=DB::table('dea_verified_hosts')->where('host',$host->value)->where('tenant_id',$row->tenant_id)->lockForUpdate()->first();
        if (!$mapping || $mapping->revoked_at!==null || $mapping->verified_at!==$row->host_verified_at) throw new ContextDenied();
        $actor=new AuthenticatedStaff(new TenantId($row->tenant_id),new StaffId($row->staff_id),new MembershipId($row->membership_id),(int)$row->membership_revision,$expires);
        $context=$this->resolver->establish($host->value,$actor);
        if ($context->tenantRevision!==(int)$row->tenant_revision || $context->branchRevision!==($row->branch_revision===null?null:(int)$row->branch_revision)) throw new ContextDenied();
        return [$row,$context,$expires];
    }

    public function authenticate(string $host,#[SensitiveParameter] string $token): ResolvedTenant
    {
        $h=$this->host($host);$digest=$this->digest($token);
        return DB::transaction(fn()=> $this->current($h,$digest)[1]);
    }

    public function rotate(string $host,#[SensitiveParameter] string $token): StaffSessionGrant
    {
        $h=$this->host($host);$digest=$this->digest($token);
        return DB::transaction(function () use ($h,$digest): StaffSessionGrant {
            [$row,$context,$expires]=$this->current($h,$digest);
            $next=bin2hex(random_bytes(32));
            if (DB::table('dea_staff_sessions')->where('token_digest',$digest)->where('host',$h->value)->where('tenant_id',$context->tenantId->value)->whereNull('revoked_at')->update(['token_digest'=>$this->digest($next)])!==1) throw new ContextDenied();
            return new StaffSessionGrant($next,$expires);
        });
    }

    public function revoke(string $host,#[SensitiveParameter] string $token): void
    {
        $h=$this->host($host);$digest=$this->digest($token);
        DB::transaction(function () use ($h,$digest): void {
            [$row,$context]=$this->current($h,$digest);
            if (DB::table('dea_staff_sessions')->where('token_digest',$digest)->where('tenant_id',$context->tenantId->value)->where('host',$h->value)->whereNull('revoked_at')->update(['revoked_at'=>TenantRows::stamp($this->clock->now())])!==1) throw new ContextDenied();
        });
    }
}
