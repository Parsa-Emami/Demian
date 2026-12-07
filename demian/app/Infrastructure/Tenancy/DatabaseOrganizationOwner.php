<?php

declare(strict_types=1);

namespace App\Infrastructure\Tenancy;

use App\Application\Tenancy\ContextDenied;
use App\Application\Tenancy\OwnerTransferId;
use App\Application\Tenancy\ResolvedTenant;
use App\Application\Tenancy\StaffSessionService;
use App\Application\Tenancy\TenantAdministration;
use DateTimeZone;
use Domain\Shared\Clock;
use Domain\Tenancy\Branch\Branch;
use Domain\Tenancy\Branch\BranchId;
use Domain\Tenancy\Branch\BranchRepository;
use Domain\Tenancy\Branch\BranchSnapshot;
use Domain\Tenancy\Branch\BranchState;
use Domain\Tenancy\OrganizationName;
use Domain\Tenancy\Staff\MembershipId;
use Domain\Tenancy\Staff\MembershipSnapshot;
use Domain\Tenancy\Staff\MembershipState;
use Domain\Tenancy\Staff\StaffId;
use Domain\Tenancy\Staff\StaffMembershipRepository;
use Domain\Tenancy\Staff\StaffRole;
use Domain\Tenancy\Tenant;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;
use SensitiveParameter;

final readonly class DatabaseOrganizationOwner
{
    public function __construct(
        private StaffSessionService $sessions,
        private TenantAdministration $administration,
        private BranchRepository $branches,
        private StaffMembershipRepository $memberships,
        private Clock $clock,
    ) {}

    private function owner(string $host,#[SensitiveParameter] string $token,callable $operation): mixed
    {
        return DB::transaction(function () use ($host,$token,$operation): mixed {
            $actor=$this->sessions->authenticate($host,$token);
            if ($actor->role!==StaffRole::OrganizationOwner || $actor->branchId!==null) throw new ContextDenied();
            $row=DB::table('dea_tenants')->where('id',$actor->tenantId->value)->lockForUpdate()->first();
            if (!$row) throw new ContextDenied();
            $tenant=TenantRows::tenant($row);
            $tenant->requireActiveTenant($actor->scope());
            if ($tenant->snapshot()->revision!==$actor->tenantRevision) throw new ContextDenied();
            return $operation($actor,$tenant);
        });
    }

    private function audit(ResolvedTenant $actor,string $permission,string $id,int $revision): void
    {
        DB::table('dea_authorization_audit')->insert(['tenant_id'=>$actor->tenantId->value,'actor_staff_id'=>$actor->staffId->value,'actor_membership_id'=>$actor->membershipId->value,'actor_role'=>$actor->role->value,'permission'=>$permission,'resource_id'=>$id,'resource_revision'=>$revision,'occurred_at'=>TenantRows::stamp($this->clock->now())]);
    }

    private function confirmPassword(ResolvedTenant $actor,#[SensitiveParameter] string $password): void
    {
        if (!DatabaseIdentityProvisioner::validPassword($password)) throw new ContextDenied();
        $row=DB::table('dea_identities')->where('id',$actor->staffId->value)->where('kind','staff')->where('enabled',true)->lockForUpdate()->first();
        if (!$row || !is_string($row->password_hash) || !password_verify($password,$row->password_hash)) throw new ContextDenied();
    }

    private function settings(ResolvedTenant $actor): array
    {
        $row=DB::table('dea_owner_settings')->where('tenant_id',$actor->tenantId->value)->lockForUpdate()->first();
        if ($row) return ['locale'=>$row->locale,'timezone'=>$row->timezone,'revision'=>(int)$row->revision];
        $defaults=DB::table('dea_provisioning')->where('tenant_id',$actor->tenantId->value)->first();
        if (!$defaults) throw new ContextDenied();
        return ['locale'=>$defaults->locale,'timezone'=>$defaults->timezone,'revision'=>1];
    }

    public function dashboard(string $host,#[SensitiveParameter] string $token): array
    {
        return $this->owner($host,$token,function (ResolvedTenant $actor,Tenant $tenant): array {
            $id=$actor->tenantId->value;
            $branches=DB::table('dea_branches')->where('tenant_id',$id)->selectRaw('state, count(*) as total')->groupBy('state')->pluck('total','state')->all();
            $members=DB::table('dea_staff_memberships')->where('tenant_id',$id)->selectRaw('state, count(*) as total')->groupBy('state')->pluck('total','state')->all();
            $reports=DB::table('dea_report_jobs')->where('tenant_id',$id)->where('tenant_revision',$actor->tenantRevision)->selectRaw('state, count(*) as total')->groupBy('state')->pluck('total','state')->all();
            $counts=static function (array $values,array $states): array {
                return array_map(fn($n)=>(int)$n,array_replace(array_fill_keys($states,0),array_intersect_key($values,array_fill_keys($states,0))));
            };
            $s=$tenant->snapshot();$settings=$this->settings($actor);
            $this->audit($actor,'owner.dashboard.read',$id,$s->revision);
            return ['tenant'=>['id'=>$id,'name'=>$s->name->value,'state'=>$s->state->value,'revision'=>$s->revision],
                'settings'=>$settings,
                'analytics'=>['kind'=>'foundation-operational-counts','branches'=>$counts($branches,['pending','active','suspended','archived']),'memberships'=>$counts($members,['invited','active','suspended','revoked']),'reports'=>$counts($reports,['pending','completed','rejected'])],
                'subscription'=>['status'=>'not_available','billing_enabled'=>false],
                'financial'=>['status'=>'not_available','amounts'=>null]];
        });
    }

    public function updateSettings(string $host,#[SensitiveParameter] string $token,string $locale,string $timezone,int $expectedRevision): array
    {
        if (!in_array($locale,['fa','en'],true) || !in_array($timezone,DateTimeZone::listIdentifiers(DateTimeZone::ALL),true) || strlen($timezone)>64 || $expectedRevision<1 || $expectedRevision===PHP_INT_MAX) throw new ContextDenied();
        return $this->owner($host,$token,function (ResolvedTenant $actor,Tenant $tenant) use ($locale,$timezone,$expectedRevision): array {
            $old=$this->settings($actor);
            if ($old['revision']!==$expectedRevision) throw new ContextDenied();
            $id=$actor->tenantId->value;
            $next=['locale'=>$locale,'timezone'=>$timezone,'revision'=>$expectedRevision+1];
            $query=DB::table('dea_owner_settings')->where('tenant_id',$id);
            if ($expectedRevision===1 && !$query->exists()) DB::table('dea_owner_settings')->insert(['tenant_id'=>$id]+$next);
            elseif ($query->where('revision',$expectedRevision)->update($next)!==1) throw new ContextDenied();
            $this->audit($actor,'owner.settings.update',$id,$next['revision']);return $next;
        });
    }

    public function registerBranch(string $host,#[SensitiveParameter] string $token,BranchId $id,OrganizationName $name): BranchSnapshot
    {
        return $this->owner($host,$token,function (ResolvedTenant $actor,Tenant $tenant) use ($id,$name): BranchSnapshot {
            $branch=Branch::register($tenant,$actor->scope(),$id,$name,$this->clock->now());
            $this->branches->insert($tenant,$actor->scope(),$branch);
            $this->audit($actor,'owner.branch.register',$id->value,1);return $branch->snapshot();
        });
    }

    public function changeBranch(string $host,#[SensitiveParameter] string $token,BranchId $id,BranchState $next,int $expectedRevision): BranchSnapshot
    {
        return $this->owner($host,$token,fn()=> $this->administration->changeBranch($host,$token,$id,$next,$expectedRevision));
    }

    public function inviteStaff(string $host,#[SensitiveParameter] string $token,MembershipId $id,StaffId $staff,StaffRole $role,?BranchId $branch): MembershipSnapshot
    {
        if ($role===StaffRole::OrganizationOwner) throw new ContextDenied();
        return $this->owner($host,$token,fn()=> $this->administration->invite($host,$token,$id,$staff,$role,$branch));
    }

    public function changeStaff(string $host,#[SensitiveParameter] string $token,MembershipId $id,MembershipState $next,int $expectedRevision): MembershipSnapshot
    {
        return $this->owner($host,$token,function (ResolvedTenant $actor,Tenant $tenant) use ($host,$token,$id,$next,$expectedRevision): MembershipSnapshot {
            $member=$this->memberships->find($tenant,$actor->scope(),$id);
            if (!$member || $member->snapshot()->role===StaffRole::OrganizationOwner) throw new ContextDenied();
            return $this->administration->changeMembership($host,$token,$id,$next,$expectedRevision);
        });
    }

    public function listAudit(string $host,#[SensitiveParameter] string $token,int $after=0,int $limit=50): array
    {
        if ($after<0 || $limit<1 || $limit>100) throw new ContextDenied();
        return $this->owner($host,$token,function (ResolvedTenant $actor,Tenant $tenant) use ($after,$limit): array {
            $rows=DB::table('dea_authorization_audit')->where('tenant_id',$actor->tenantId->value)->where('id','>',$after)->orderBy('id')->limit($limit)->get(['id','actor_membership_id','actor_role','permission','resource_id','resource_revision','occurred_at'])->map(fn($row)=>(array)$row)->all();
            $this->audit($actor,'owner.audit.read',$actor->tenantId->value,$actor->tenantRevision);
            return $rows;
        });
    }

    private function activeOwner(Tenant $tenant,ResolvedTenant $actor,MembershipId $id): MembershipSnapshot
    {
        $member=$this->memberships->find($tenant,$actor->scope(),$id);
        if (!$member) throw new ContextDenied();
        $s=$member->snapshot();
        if ($s->role!==StaffRole::OrganizationOwner || $s->state!==MembershipState::Active || $s->branchId!==null) throw new ContextDenied();
        $identity=DB::table('dea_identities')->where('id',$s->staffId->value)->where('kind','staff')->where('enabled',true)->lockForUpdate()->first();
        if (!$identity || !is_string($identity->password_hash) || password_get_info($identity->password_hash)['algoName']!=='bcrypt') throw new ContextDenied();
        return $s;
    }

    public function requestTransfer(string $host,#[SensitiveParameter] string $token,#[SensitiveParameter] string $password,OwnerTransferId $transfer,MembershipId $recipient): void
    {
        $this->owner($host,$token,function (ResolvedTenant $actor,Tenant $tenant) use ($password,$transfer,$recipient): void {
            $this->confirmPassword($actor,$password);
            $target=$this->activeOwner($tenant,$actor,$recipient);
            if ($target->staffId->equals($actor->staffId)) throw new ContextDenied();
            $now=$this->clock->now();
            try {
                DB::table('dea_owner_transfers')->insert(['tenant_id'=>$actor->tenantId->value,'id'=>$transfer->value,'tenant_revision'=>$actor->tenantRevision,'source_membership_id'=>$actor->membershipId->value,'source_revision'=>$actor->membershipRevision,'target_membership_id'=>$recipient->value,'target_revision'=>$target->revision,'issued_at'=>TenantRows::stamp($now),'expires_at'=>TenantRows::stamp($now->modify('+15 minutes')),'state'=>'pending','finished_at'=>null]);
            } catch (UniqueConstraintViolationException) { throw new ContextDenied(); }
            $this->audit($actor,'owner.transfer.request',$transfer->value,$actor->tenantRevision);
        });
    }

    public function acceptTransfer(string $host,#[SensitiveParameter] string $token,#[SensitiveParameter] string $password,OwnerTransferId $transfer): void
    {
        $this->owner($host,$token,function (ResolvedTenant $actor,Tenant $tenant) use ($host,$token,$password,$transfer): void {
            $this->confirmPassword($actor,$password);
            $query=DB::table('dea_owner_transfers')->where('tenant_id',$actor->tenantId->value)->where('id',$transfer->value);
            $row=(clone $query)->lockForUpdate()->first();
            if (!$row || $row->state!=='pending' || $row->target_membership_id!==$actor->membershipId->value || (int)$row->target_revision!==$actor->membershipRevision || (int)$row->tenant_revision!==$actor->tenantRevision) throw new ContextDenied();
            $source=$this->activeOwner($tenant,$actor,new MembershipId($row->source_membership_id));
            if ($source->staffId->equals($actor->staffId) || $source->revision!==(int)$row->source_revision) throw new ContextDenied();
            $at=$this->clock->now();
            if (TenantRows::parseTimestamp($row->issued_at)>$at || TenantRows::parseTimestamp($row->expires_at)<=$at) throw new ContextDenied();
            $this->administration->changeMembership($host,$token,$source->id,MembershipState::Suspended,$source->revision);
            if ($query->where('state','pending')->update(['state'=>'accepted','finished_at'=>TenantRows::stamp($at)])!==1) throw new ContextDenied();
            $this->audit($actor,'owner.transfer.accept',$transfer->value,$actor->tenantRevision);
        });
    }

    public function cancelTransfer(string $host,#[SensitiveParameter] string $token,OwnerTransferId $transfer): void
    {
        $this->owner($host,$token,function (ResolvedTenant $actor,Tenant $tenant) use ($transfer): void {
            $query=DB::table('dea_owner_transfers')->where('tenant_id',$actor->tenantId->value)->where('id',$transfer->value)->where('source_membership_id',$actor->membershipId->value)->where('source_revision',$actor->membershipRevision)->where('tenant_revision',$actor->tenantRevision)->where('state','pending');
            if ($query->update(['state'=>'cancelled','finished_at'=>TenantRows::stamp($this->clock->now())])!==1) throw new ContextDenied();
            $this->audit($actor,'owner.transfer.cancel',$transfer->value,$actor->tenantRevision);
        });
    }
}
