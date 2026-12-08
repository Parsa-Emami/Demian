<?php
declare(strict_types=1);
namespace App\Infrastructure\Tenancy;

use App\Application\Tenancy\ContextDenied;
use App\Application\Tenancy\ResolvedTenant;
use App\Application\Tenancy\StaffSessionService;
use Domain\Tenancy\Localization\TenantLocale;
use Domain\Shared\Clock;
use Domain\Tenancy\Staff\StaffRole;
use Illuminate\Support\Facades\DB;
use SensitiveParameter;

final readonly class DatabaseTenantConfiguration
{
    private const FLAGS=['staff_invitation_preview'=>false,'competition_preview'=>false,'report_preview'=>false];

    public function __construct(private StaffSessionService $sessions,private Clock $clock) {}

    private function authorized(string $host,#[SensitiveParameter] string $token,bool $write,callable $operation): mixed
    {
        return DB::transaction(function () use ($host,$token,$write,$operation): mixed {
            $a=$this->sessions->authenticate($host,$token);
            if ($a->branchId!==null || !in_array($a->role,[StaffRole::OrganizationOwner,StaffRole::OrganizationAdmin],true) || ($write && $a->role!==StaffRole::OrganizationOwner)) throw new ContextDenied();
            $t=DB::table('dea_tenants')->where('id',$a->tenantId->value)->where('state','active')->lockForUpdate()->first();
            if (!$t || (int)$t->revision!==$a->tenantRevision) throw new ContextDenied();
            return $operation($a);
        },3);
    }

    private function validate(string $locale,string $timezone,array $flags): array
    {
        try { new TenantLocale($locale,$timezone,1); } catch (\DomainException) { throw new ContextDenied(); }
        if (count($flags)!==count(self::FLAGS) || array_diff_key($flags,self::FLAGS)) throw new ContextDenied();
        foreach ($flags as $v) if (!is_bool($v)) throw new ContextDenied();
        return array_replace(self::FLAGS,$flags);
    }

    private function digest(string $tenant,array $s): string
    {
        return hash('sha256',json_encode([$tenant,$s['revision'],$s['locale'],$s['timezone'],$s['flags']],JSON_THROW_ON_ERROR));
    }

    private function snapshot(string $tenant,object $row): array
    {
        $flags=[];
        foreach (self::FLAGS as $key=>$default) {
            if (!in_array($row->$key,[0,1,'0','1',false,true],true)) throw new ContextDenied();
            $flags[$key]=(bool)$row->$key;
        }
        $s=['revision'=>(int)$row->revision,'locale'=>$row->locale,'timezone'=>$row->timezone,'flags'=>$this->validate($row->locale,$row->timezone,$flags)];
        if ($s['revision']<1 || !hash_equals($row->digest,$this->digest($tenant,$s))) throw new ContextDenied();
        return $s;
    }

    private function current(string $tenant): array
    {
        $owner=DB::table('dea_owner_settings')->where('tenant_id',$tenant)->lockForUpdate()->first();
        $p=$owner??DB::table('dea_provisioning')->where('tenant_id',$tenant)->lockForUpdate()->first();
        if (!$p) throw new ContextDenied();
        $revision=$owner?(int)$owner->revision:1;
        $latest=DB::table('dea_organization_config_versions')->where('tenant_id',$tenant)->orderByDesc('revision')->lockForUpdate()->first();
        if ($latest) {
            $s=$this->snapshot($tenant,$latest);
            if ($s['revision']!==$revision || $s['locale']!==$p->locale || $s['timezone']!==$p->timezone) throw new ContextDenied();
            return $s;
        }
        if ($revision<1) throw new ContextDenied();
        return ['revision'=>$revision,'locale'=>$p->locale,'timezone'=>$p->timezone,'flags'=>$this->validate($p->locale,$p->timezone,self::FLAGS)];
    }

    private function append(ResolvedTenant $a,array $s,string $action,?int $restored): void
    {
        $tenant=$a->tenantId->value;
        DB::table('dea_organization_config_versions')->insert(['tenant_id'=>$tenant,'revision'=>$s['revision'],'locale'=>$s['locale'],'timezone'=>$s['timezone'],'digest'=>$this->digest($tenant,$s),'action'=>$action,'restored_from'=>$restored,'actor_membership_id'=>$a->membershipId->value,'occurred_at'=>TenantRows::stamp($this->clock->now())]+$s['flags']);
    }

    private function write(ResolvedTenant $a,array $old,string $locale,string $timezone,array $flags,int $expected,?int $restored=null): array
    {
        $flags=$this->validate($locale,$timezone,$flags);
        if ($expected!==$old['revision'] || $expected<1 || $expected===PHP_INT_MAX) throw new ContextDenied();
        $tenant=$a->tenantId->value;
        if (!DB::table('dea_organization_config_versions')->where('tenant_id',$tenant)->exists()) $this->append($a,$old,'baseline',null);
        $s=['revision'=>$expected+1,'locale'=>$locale,'timezone'=>$timezone,'flags'=>$flags];
        $q=DB::table('dea_owner_settings')->where('tenant_id',$tenant);
        $presentation=['locale'=>$locale,'timezone'=>$timezone,'revision'=>$s['revision']];
        if (!$q->exists()) DB::table('dea_owner_settings')->insert(['tenant_id'=>$tenant]+$presentation);
        elseif ($q->where('revision',$expected)->update($presentation)!==1) throw new ContextDenied();
        $this->append($a,$s,$restored===null?'update':'rollback',$restored);
        DB::table('dea_authorization_audit')->insert(['tenant_id'=>$tenant,'actor_staff_id'=>$a->staffId->value,'actor_membership_id'=>$a->membershipId->value,'actor_role'=>$a->role->value,'permission'=>$restored===null?'owner.settings.update':'owner.settings.rollback','resource_id'=>$tenant,'resource_revision'=>$s['revision'],'occurred_at'=>TenantRows::stamp($this->clock->now())]);
        return $s;
    }

    public function forAuthorizedTenant(ResolvedTenant $actor): TenantLocale
    {
        $s=$this->current($actor->tenantId->value);
        return new TenantLocale($s['locale'],$s['timezone'],$s['revision']);
    }

    public function publicFixture(string $host): TenantLocale
    {
        if (!app()->environment('testing') || config('dea-localization.fixture_enabled')!==true || !LegacyHostBoundary::enabled()) throw new ContextDenied();
        $host=new \App\Application\Tenancy\HostName($host);
        LegacyHostBoundary::permitProvisioning($host);
        return DB::transaction(function() use ($host): TenantLocale {
            $row=DB::table('dea_verified_hosts as h')->join('dea_tenants as t','t.id','=','h.tenant_id')->where('h.host',$host->value)
                ->whereNull('h.revoked_at')->where('h.verified_at','<=',TenantRows::stamp($this->clock->now()))->where('t.state','active')
                ->whereNotExists(function($q){$q->selectRaw('1')->from('dea_legacy_migrations as m')->whereColumn('m.tenant_id','t.id');})->select('t.id')->lockForUpdate()->first();
            if (!$row) throw new ContextDenied();
            $s=$this->current($row->id);
            return new TenantLocale($s['locale'],$s['timezone'],$s['revision']);
        },3);
    }

    public function read(string $host,#[SensitiveParameter] string $token): array
    {
        return $this->authorized($host,$token,false,fn(ResolvedTenant $a)=>$this->current($a->tenantId->value));
    }

    public function updatePresentation(string $host,#[SensitiveParameter] string $token,string $locale,string $timezone,int $expected): array
    {
        return $this->authorized($host,$token,true,function (ResolvedTenant $a) use ($locale,$timezone,$expected): array {
            $old=$this->current($a->tenantId->value);
            return $this->write($a,$old,$locale,$timezone,$old['flags'],$expected);
        });
    }

    public function update(string $host,#[SensitiveParameter] string $token,string $locale,string $timezone,array $flags,int $expected): array
    {
        if (!app()->environment('testing') || config('demian-coupons.dea24_fixture_enabled')!==true) throw new ContextDenied();
        return $this->authorized($host,$token,true,fn(ResolvedTenant $a)=>$this->write($a,$this->current($a->tenantId->value),$locale,$timezone,$flags,$expected));
    }

    public function rollback(string $host,#[SensitiveParameter] string $token,int $target,int $expected): array
    {
        if (!app()->environment('testing') || config('demian-coupons.dea24_fixture_enabled')!==true) throw new ContextDenied();
        return $this->authorized($host,$token,true,function (ResolvedTenant $a) use ($target,$expected): array {
            $old=$this->current($a->tenantId->value);
            if ($target<1 || $target>=$expected || $expected!==$old['revision']) throw new ContextDenied();
            $row=DB::table('dea_organization_config_versions')->where('tenant_id',$a->tenantId->value)->where('revision',$target)->lockForUpdate()->first();
            if (!$row) throw new ContextDenied();
            $s=$this->snapshot($a->tenantId->value,$row);
            return $this->write($a,$old,$s['locale'],$s['timezone'],$s['flags'],$expected,$target);
        });
    }

    public function effectivePreviews(string $host,#[SensitiveParameter] string $token): array
    {
        $flags=$this->read($host,$token)['flags'];
        if (!app()->environment('testing') || config('demian-coupons.dea24_fixture_enabled')!==true) return self::FLAGS;
        return [
            'staff_invitation_preview'=>$flags['staff_invitation_preview'] && config('demian-coupons.dea22_fixture_enabled')===true,
            'competition_preview'=>$flags['competition_preview'] && config('demian-coupons.dea23_fixture_enabled')===true,
            'report_preview'=>$flags['report_preview'],
        ];
    }
}
