<?php
declare(strict_types=1);
namespace App\Infrastructure\Tenancy;

use App\Application\Tenancy\ContextDenied;
use App\Application\Tenancy\HostName;
use App\Application\Tenancy\Permission;
use App\Application\Tenancy\ResolvedTenant;
use App\Application\Tenancy\StaffSessionService;
use App\Application\Tenancy\TenantAdministration;
use App\Application\Tenancy\TenantPermissionPolicy;
use Domain\Shared\Clock;
use Domain\Tenancy\Branch\BranchId;
use Domain\Tenancy\Scope;
use Domain\Tenancy\Staff\MembershipId;
use Domain\Tenancy\Staff\MembershipState;
use Domain\Tenancy\Staff\StaffId;
use Domain\Tenancy\Staff\StaffRole;
use Domain\Tenancy\Staff\StaffMembershipRepository;
use Domain\Tenancy\TenantId;
use Illuminate\Support\Facades\DB;
use SensitiveParameter;

final readonly class DatabaseStaffInvitations
{
    public function __construct(private StaffSessionService $sessions,private TenantAdministration $admin,private StaffMembershipRepository $memberships,private TenantPermissionPolicy $policy,private Clock $clock) {}

    private function guard(): void
    {
        if (!app()->environment('testing') || config('demian-coupons.dea22_fixture_enabled')!==true) throw new ContextDenied();
    }

    private function audit(ResolvedTenant $actor,string $action,MembershipId $id,int $revision): void
    {
        DB::table('dea_authorization_audit')->insert(['tenant_id'=>$actor->tenantId->value,'actor_staff_id'=>$actor->staffId->value,'actor_membership_id'=>$actor->membershipId->value,'actor_role'=>$actor->role->value,'permission'=>$action,'resource_id'=>$id->value,'resource_revision'=>$revision,'occurred_at'=>TenantRows::stamp($this->clock->now())]);
    }

    private function digest(#[SensitiveParameter] string $secret): string
    {
        if (!preg_match('/\A[0-9a-f]{64}\z/D',$secret)) throw new ContextDenied();
        return hash('sha256','dea-staff-invitation-v1|'.$secret);
    }

    public function issue(string $host,#[SensitiveParameter] string $token,MembershipId $id,StaffId $staff,StaffRole $role,?BranchId $branch): array
    {
        $this->guard();
        if ($role===StaffRole::OrganizationOwner) throw new ContextDenied();
        $guarded=function (ResolvedTenant $actor) use ($host,$token,$id,$staff,$role,$branch): array {
            $member=$this->admin->invite($host,$token,$id,$staff,$role,$branch);
            $identity=DB::table('dea_identities')->where('id',$staff->value)->where('kind','staff')->where('enabled',true)->lockForUpdate()->first();
            $mapping=DB::table('dea_verified_hosts')->where('host',$actor->host->value)->where('tenant_id',$actor->tenantId->value)->whereNull('revoked_at')->lockForUpdate()->first();
            $branchRow=$branch===null?null:DB::table('dea_branches')->where('tenant_id',$actor->tenantId->value)->where('id',$branch->value)->where('state','active')->lockForUpdate()->first();
            if (!$identity || !$mapping || ($branch!==null && !$branchRow)) throw new ContextDenied();
            $now=$this->clock->now();$expires=$now->modify('+24 hours');$secret=bin2hex(random_bytes(32));
            DB::table('dea_staff_invitations')->insert(['tenant_id'=>$actor->tenantId->value,'membership_id'=>$id->value,'issuer_membership_id'=>$actor->membershipId->value,'issuer_revision'=>$actor->membershipRevision,'membership_revision'=>$member->revision,'tenant_revision'=>$actor->tenantRevision,'identity_revision'=>(int)$identity->revision,'branch_revision'=>$branchRow===null?null:(int)$branchRow->revision,'host'=>$actor->host->value,'host_verified_at'=>$mapping->verified_at,'secret_digest'=>$this->digest($secret),'state'=>'pending','issued_at'=>TenantRows::stamp($now),'expires_at'=>TenantRows::stamp($expires),'finished_at'=>null]);
            $this->audit($actor,'staff.invitation.issue',$id,$member->revision);
            return ['membership_id'=>$id->value,'secret'=>$secret,'expires_at'=>TenantRows::stamp($expires)];
        };
        if (config('demian-subscriptions.entitlements_fixture_enabled')===true) return app(DatabaseFeatureEntitlements::class)->protect($host,$token,\Domain\Tenancy\Subscription\FeatureEntitlement::StaffInvite,$guarded);
        return DB::transaction(fn()=>$guarded($this->sessions->authenticate($host,$token)),3);
    }

    /** Count attempts outside the acceptance transaction so denials cannot roll back the window. */
    private function consumeAttempt(HostName $host,MembershipId $id): void
    {
        DB::transaction(function () use ($host,$id): void {
            $mapping=DB::table('dea_verified_hosts')->where('host',$host->value)->whereNull('revoked_at')->lockForUpdate()->first();
            if (!$mapping || $mapping->host!==$host->value) throw new ContextDenied();
            $tenant=DB::table('dea_tenants')->where('id',$mapping->tenant_id)->where('state','active')->lockForUpdate()->first();
            if (!$tenant) throw new ContextDenied();
            $q=DB::table('dea_staff_invitations')->where('tenant_id',$mapping->tenant_id)->where('membership_id',$id->value)->where('host',$host->value)->where('state','pending');
            $row=(clone $q)->lockForUpdate()->first();$now=$this->clock->now();
            if (!$row || $row->host_verified_at!==$mapping->verified_at || TenantRows::parseTimestamp($row->expires_at)<=$now) throw new ContextDenied();
            $window=$row->attempt_window_at===null?null:TenantRows::parseTimestamp($row->attempt_window_at);
            if ($window!==null && $window>$now) throw new ContextDenied();
            $reset=$window===null || $now>=$window->modify('+60 seconds');
            $count=$reset?0:(int)$row->attempt_count;
            if ($count<0 || $count>=5) throw new ContextDenied();
            if ($q->update(['attempt_window_at'=>$reset?TenantRows::stamp($now):$row->attempt_window_at,'attempt_count'=>$count+1])!==1) throw new ContextDenied();
        },3);
    }

    public function accept(string $host,MembershipId $id,#[SensitiveParameter] string $secret,string $login,#[SensitiveParameter] string $password): array
    {
        $this->guard();$digest=$this->digest($secret);$host=new HostName($host);
        if (!DatabaseIdentityProvisioner::validLogin($login) || !DatabaseIdentityProvisioner::validPassword($password)) throw new ContextDenied();
        $this->consumeAttempt($host,$id);
        return DB::transaction(function () use ($host,$id,$digest,$login,$password): array {
            $identity=DB::table('dea_identities')->where('login',$login)->where('kind','staff')->where('enabled',true)->lockForUpdate()->first();
            if (!$identity || $identity->login!==$login || !is_string($identity->password_hash) || !password_verify($password,$identity->password_hash)) throw new ContextDenied();
            $mapping=DB::table('dea_verified_hosts')->where('host',$host->value)->whereNull('revoked_at')->lockForUpdate()->first();
            if (!$mapping || $mapping->host!==$host->value) throw new ContextDenied();
            $tid=new TenantId($mapping->tenant_id);$scope=Scope::tenant($tid);
            $row=DB::table('dea_tenants')->where('id',$tid->value)->where('state','active')->lockForUpdate()->first();
            if (!$row) throw new ContextDenied();
            $tenant=TenantRows::tenant($row);
            $q=DB::table('dea_staff_invitations')->where('tenant_id',$tid->value)->where('membership_id',$id->value);
            $inv=(clone $q)->lockForUpdate()->first();$now=$this->clock->now();
            if (!$inv || $inv->state!=='pending' || !hash_equals($inv->secret_digest,$digest) || $inv->host!==$host->value || $inv->host_verified_at!==$mapping->verified_at || (int)$inv->tenant_revision!==(int)$row->revision || (int)$inv->identity_revision!==(int)$identity->revision || TenantRows::parseTimestamp($inv->issued_at)>$now || TenantRows::parseTimestamp($inv->expires_at)<=$now) throw new ContextDenied();
            $member=$this->memberships->find($tenant,$scope,$id)??throw new ContextDenied();$s=$member->snapshot();
            if ($s->staffId->value!==$identity->id || $s->state!==MembershipState::Invited || $s->revision!==(int)$inv->membership_revision || $s->role===StaffRole::OrganizationOwner) throw new ContextDenied();
            $branch=TenantRows::relatedBranch($tenant,$scope,$s->branchId,true);
            if ($branch?->snapshot()->revision!==($inv->branch_revision===null?null:(int)$inv->branch_revision)) throw new ContextDenied();
            $issuer=$this->memberships->find($tenant,$scope,new MembershipId($inv->issuer_membership_id))??throw new ContextDenied();$i=$issuer->snapshot();
            if ($i->state!==MembershipState::Active || $i->revision!==(int)$inv->issuer_revision || !DB::table('dea_identities')->where('id',$i->staffId->value)->where('kind','staff')->where('enabled',true)->lockForUpdate()->first()) throw new ContextDenied();
            $issuerBranch=TenantRows::relatedBranch($tenant,$scope,$i->branchId,true);
            $issuerContext=new ResolvedTenant($host,$tid,$i->staffId,$i->id,$i->role,$i->branchId,(int)$row->revision,$i->revision,$issuerBranch?->snapshot()->revision);
            $this->policy->membership($issuerContext,$s,Permission::MembershipInvite);
            $next=$member->transition($tenant,$scope,$branch,MembershipState::Active,$now);
            if ($q->where('state','pending')->update(['state'=>'accepted','finished_at'=>TenantRows::stamp($now)])!==1) throw new ContextDenied();
            $this->memberships->replace($tenant,$scope,$next,$s->revision);
            $recipient=new ResolvedTenant($host,$tid,$s->staffId,$id,$s->role,$s->branchId,(int)$row->revision,$next->snapshot()->revision,$branch?->snapshot()->revision);
            $this->audit($recipient,'staff.invitation.accept',$id,$next->snapshot()->revision);
            return ['membership_id'=>$id->value,'state'=>'active','revision'=>$next->snapshot()->revision];
        },3);
    }
}
