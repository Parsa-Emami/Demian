<?php
declare(strict_types=1);
namespace App\Infrastructure\Tenancy;
use App\Application\Tenancy\ContextDenied;
use App\Application\Tenancy\DomainOwnershipObservation;
use App\Application\Tenancy\DomainTlsApproval;
use App\Application\Tenancy\HostName;
use App\Application\Tenancy\ResolvedTenant;
use App\Application\Tenancy\StaffSessionService;
use Domain\Shared\Clock;
use Domain\Tenancy\Scope;
use Domain\Tenancy\Staff\StaffRole;
use Domain\Tenancy\TenantId;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;
use SensitiveParameter;

/** Diagnostic fixture only: never activates a real host. */
final readonly class DatabaseCustomDomains
{
    public function __construct(private StaffSessionService $sessions,private Clock $clock) {}
    private function gate(): void
    {
        if (!app()->environment('testing') || config('dea-domains.fixture_enabled')!==true) throw new ContextDenied();
    }
    private function host(string $raw): HostName
    {
        $h=new HostName($raw);
        if (strlen($h->value)>230 || preg_match('/(?:^|\.)(?:localhost|local|internal|invalid|onion|github\.io|demiancafe\.ir)\z/D',$h->value)) throw new ContextDenied();
        LegacyHostBoundary::permitProvisioning($h);return $h;
    }
    private function tenant(TenantId $t): object
    {
        $row=DB::table('dea_tenants')->where('id',$t->value)->where('state','active')->lockForUpdate()->first();
        if (!$row || DB::table('dea_legacy_migrations')->where('tenant_id',$t->value)->exists()) throw new ContextDenied();
        return $row;
    }
    private function owner(string $host,#[SensitiveParameter] string $token): ResolvedTenant
    {
        $a=$this->sessions->authenticate($host,$token);
        if ($a->role!==StaffRole::OrganizationOwner || $a->branchId!==null || (int)$this->tenant($a->tenantId)->revision!==$a->tenantRevision) throw new ContextDenied();
        return $a;
    }
    private function digest(array $v): string {return hash('sha256',json_encode($v,JSON_THROW_ON_ERROR));}
    private function history(TenantId $t,HostName $h): ?array
    {
        $rows=DB::table('dea_custom_domain_versions')->where('tenant_id',$t->value)->where('host',$h->value)->orderBy('revision')->limit(101)->get();
        if ($rows->count()>100) throw new ContextDenied();
        $last=null;
        foreach ($rows as $row) {
            $v=json_decode($row->snapshot,true,16,JSON_THROW_ON_ERROR);
            if (!is_array($v) || ($v['host']??null)!==$h->value || ($v['tenant_id']??null)!==$t->value ||
                ($v['revision']??null)!==(int)$row->revision || $v['revision']!==($last['revision']??0)+1 ||
                ($v['previous_digest']??null)!==($last['digest']??null) || !hash_equals($row->digest,$this->digest($v)) ||
                !in_array($v['state'],['pending','dns_verified','fixture_ready','revoked'],true) || !is_bool($v['reserved']) ||
                ($last && ($last['state']==='revoked' || ($last['reserved'] && !$v['reserved']) || $v['changed_at']<$last['changed_at']))) throw new ContextDenied();
            foreach (['changed_at','challenge_expires_at','dns_expires_at','ready_expires_at'] as $key) if ($v[$key]!==null) TenantRows::parseTimestamp($v[$key]);
            $last=$v+['digest'=>$row->digest];
        }
        return $last;
    }
    private function next(TenantId $t,HostName $h,?array $old,int $expected,array $patch): array
    {
        if ($expected!==($old['revision']??0) || $expected<0 || $expected>=100 || ($old['state']??null)==='revoked') throw new ContextDenied();
        $at=TenantRows::stamp($this->clock->now());
        if ($old && $at<$old['changed_at']) throw new ContextDenied();
        $v=array_replace($old??['tenant_id'=>$t->value,'host'=>$h->value,'revision'=>0,'tenant_revision'=>0,'state'=>'pending','challenge_digest'=>null,'challenge_expires_at'=>null,'dns_digest'=>null,'dns_expires_at'=>null,'tls_digest'=>null,'ready_expires_at'=>null,'profile'=>null,'reserved'=>false,'changed_at'=>$at,'previous_digest'=>null],$patch,
            ['revision'=>$expected+1,'changed_at'=>$at,'previous_digest'=>$old['digest']??null]);
        unset($v['digest']);$digest=$this->digest($v);
        DB::table('dea_custom_domain_versions')->insert(['tenant_id'=>$t->value,'host'=>$h->value,'revision'=>$v['revision'],'snapshot'=>json_encode($v,JSON_THROW_ON_ERROR),'digest'=>$digest]);
        return $v;
    }
    private function view(array $v): array
    {
        return array_intersect_key($v,array_flip(['host','revision','state','profile','dns_digest','challenge_expires_at','dns_expires_at','ready_expires_at','reserved']))+['production_authorized'=>false];
    }
    private function available(TenantId $t,HostName $h,?array $old): void
    {
        if (DB::table('dea_provisioning')->where('host',$h->value)->lockForUpdate()->first()) throw new ContextDenied();
        $m=DB::table('dea_verified_hosts')->where('host',$h->value)->lockForUpdate()->first();
        if ($m && (!($old['reserved']??false) || $m->tenant_id!==$t->value || $m->revoked_at===null || $m->revoked_at!==$m->verified_at)) throw new ContextDenied();
        if (!$m && ($old['reserved']??false)) throw new ContextDenied();
    }
    public function begin(string $managementHost,#[SensitiveParameter] string $token,string $customHost,int $expected): array
    {
        $this->gate();$h=$this->host($customHost);
        return DB::transaction(function() use ($managementHost,$token,$h,$expected): array {
            $a=$this->owner($managementHost,$token);$t=$a->tenantId;$old=$this->history($t,$h);$this->available($t,$h,$old);
            if (!$old && DB::table('dea_custom_domain_versions')->where('tenant_id',$t->value)->distinct()->count('host')>=16) throw new ContextDenied();
            $challenge='demian-verification='.bin2hex(random_bytes(32));
            $v=$this->next($t,$h,$old,$expected,['tenant_revision'=>$a->tenantRevision,'state'=>'pending','challenge_digest'=>hash('sha256',$challenge),'challenge_expires_at'=>TenantRows::stamp($this->clock->now()->modify('+24 hours')),'dns_digest'=>null,'dns_expires_at'=>null,'tls_digest'=>null,'ready_expires_at'=>null,'profile'=>null]);
            return $this->view($v)+['record_name'=>'_demian-verify.'.$h->value,'record_type'=>'TXT','record_value'=>$challenge];
        },3);
    }
    public function verifyDns(Scope $platform,TenantId $t,int $expected,DomainOwnershipObservation $observation): array
    {
        $platform->requirePlatform();$this->gate();$h=$this->host($observation->host->value);
        return DB::transaction(function() use ($t,$h,$expected,$observation): array {
            $tenant=$this->tenant($t);$old=$this->history($t,$h);$this->available($t,$h,$old);$now=$this->clock->now();
            if (!$old || $old['state']!=='pending' || $old['tenant_revision']!==(int)$tenant->revision ||
                $now>=TenantRows::parseTimestamp($old['challenge_expires_at']) ||
                $observation->observedAt>$now || $observation->observedAt<TenantRows::parseTimestamp($old['changed_at']) ||
                $observation->observedAt<=$now->modify('-'.min(300,$observation->ttl).' seconds') ||
                !hash_equals($old['challenge_digest'],hash('sha256',$observation->txt[0]))) throw new ContextDenied();
            return $this->view($this->next($t,$h,$old,$expected,['state'=>'dns_verified','challenge_digest'=>null,'challenge_expires_at'=>null,'dns_digest'=>$observation->digest(),'dns_expires_at'=>TenantRows::stamp($observation->observedAt->modify('+'.min(300,$observation->ttl).' seconds'))]));
        },3);
    }
    public function approveTls(Scope $platform,TenantId $t,int $expected,DomainTlsApproval $approval): array
    {
        $platform->requirePlatform();$this->gate();$h=$this->host($approval->host->value);
        try {
            return DB::transaction(function() use ($t,$h,$expected,$approval): array {
                $tenant=$this->tenant($t);$old=$this->history($t,$h);$this->available($t,$h,$old);$now=$this->clock->now();
                if (!$old || $old['state']!=='dns_verified' || $old['tenant_revision']!==(int)$tenant->revision ||
                    !hash_equals($old['dns_digest'],$approval->dnsDigest) || $now>=TenantRows::parseTimestamp($old['dns_expires_at']) ||
                    $approval->observedAt>$now || $approval->observedAt<TenantRows::parseTimestamp($old['changed_at']) ||
                    $approval->observedAt<=$now->modify('-5 minutes') || $approval->expiresAt<=$now) throw new ContextDenied();
                if (!$old['reserved']) {
                    $at=TenantRows::stamp($now);
                    DB::table('dea_verified_hosts')->insert(['host'=>$h->value,'tenant_id'=>$t->value,'verified_at'=>$at,'revoked_at'=>$at]);
                }
                $lease=min(TenantRows::parseTimestamp($old['dns_expires_at']),$approval->expiresAt);
                return $this->view($this->next($t,$h,$old,$expected,['state'=>'fixture_ready','reserved'=>true,'profile'=>$approval->profile,'tls_digest'=>$this->digest([$h->value,$approval->profile,$approval->dnsDigest,$approval->certificateDigest,TenantRows::stamp($approval->observedAt),TenantRows::stamp($approval->expiresAt)]),'ready_expires_at'=>TenantRows::stamp($lease)]));
            },3);
        } catch (UniqueConstraintViolationException) {throw new ContextDenied();}
    }
    public function resolveFixture(Scope $platform,string $rawHost): ?array
    {
        $platform->requirePlatform();$this->gate();$h=$this->host($rawHost);
        return DB::transaction(function() use ($h): ?array {
            $mapping=DB::table('dea_verified_hosts')->where('host',$h->value)->first();
            if (!$mapping || $mapping->revoked_at===null || $mapping->revoked_at!==$mapping->verified_at) return null;
            $t=new TenantId($mapping->tenant_id);
            $row=DB::table('dea_tenants')->where('id',$t->value)->where('state','active')->lockForUpdate()->first();
            if (!$row || DB::table('dea_legacy_migrations')->where('tenant_id',$t->value)->exists()) return null;
            $v=$this->history($t,$h);
            if (!$v || $v['state']!=='fixture_ready' || !$v['reserved'] || $v['tenant_revision']!==(int)$row->revision || $this->clock->now()>=TenantRows::parseTimestamp($v['ready_expires_at'])) return null;
            $this->available($t,$h,$v);return $this->view($v)+['tenant_id'=>$t->value];
        },3);
    }
    public function revoke(string $managementHost,#[SensitiveParameter] string $token,string $rawHost,int $expected): array
    {
        $this->gate();$h=$this->host($rawHost);
        return DB::transaction(function() use ($managementHost,$token,$h,$expected): array {
            $a=$this->owner($managementHost,$token);$old=$this->history($a->tenantId,$h);
            if (!$old) throw new ContextDenied();
            if ($old['reserved']) $this->available($a->tenantId,$h,$old);
            return $this->view($this->next($a->tenantId,$h,$old,$expected,['state'=>'revoked','challenge_digest'=>null,'challenge_expires_at'=>null,'dns_digest'=>null,'dns_expires_at'=>null,'tls_digest'=>null,'ready_expires_at'=>null,'profile'=>null]));
        },3);
    }
}
