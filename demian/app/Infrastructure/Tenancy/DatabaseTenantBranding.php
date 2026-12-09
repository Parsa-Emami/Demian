<?php
declare(strict_types=1);
namespace App\Infrastructure\Tenancy;

use App\Application\Tenancy\ContextDenied;
use App\Application\Tenancy\ResolvedTenant;
use App\Application\Tenancy\StaffSessionService;
use Domain\Shared\Clock;
use Domain\Tenancy\Branding\BrandTokens;
use Domain\Tenancy\Staff\StaffRole;
use Illuminate\Support\Facades\DB;
use SensitiveParameter;

final readonly class DatabaseTenantBranding
{
    private const MAX_REVISIONS=1000;
    public function __construct(private StaffSessionService $sessions,private Clock $clock) {}
    private function authorized(string $host,#[SensitiveParameter] string $token,bool $write,callable $operation): mixed
    {
        if (!app()->environment('testing') || config('dea-branding.fixture_enabled')!==true) throw new ContextDenied();
        return DB::transaction(function() use ($host,$token,$write,$operation): mixed {
            $a=$this->sessions->authenticate($host,$token);
            if ($a->branchId!==null || !in_array($a->role,[StaffRole::OrganizationOwner,StaffRole::OrganizationAdmin],true) || ($write && $a->role!==StaffRole::OrganizationOwner)) throw new ContextDenied();
            $t=DB::table('dea_tenants')->where('id',$a->tenantId->value)->where('state','active')->lockForUpdate()->first();
            if (!$t || (int)$t->revision!==$a->tenantRevision || DB::table('dea_legacy_migrations')->where('tenant_id',$a->tenantId->value)->exists()) throw new ContextDenied();
            return $operation($a);
        },3);
    }
    private function hash(array $data): string
    {
        return hash('sha256',json_encode($data,JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE));
    }
    private function history(string $tenant): array
    {
        $rows=DB::table('dea_brand_versions')->where('tenant_id',$tenant)->orderBy('revision')->limit(self::MAX_REVISIONS+1)->get();
        if ($rows->count()>self::MAX_REVISIONS) throw new ContextDenied();
        $history=[0=>['revision'=>0,'tokens'=>BrandTokens::DEFAULT,'digest'=>null,'occurred_at'=>null]];
        $last=$history[0];
        foreach ($rows as $row) {
            $tokens=(new BrandTokens(json_decode($row->tokens_json,true,8,JSON_THROW_ON_ERROR)))->values;
            $revision=(int)$row->revision;$restored=$row->restored_from===null?null:(int)$row->restored_from;
            TenantRows::parseTimestamp($row->occurred_at);
            $digest=$this->hash([$tenant,$revision,$tokens,$row->action,$restored,$row->actor_membership_id,$row->occurred_at,$last['digest']]);
            if ($revision!==$last['revision']+1 || $row->previous_digest!==$last['digest'] || !hash_equals($row->digest,$digest) ||
                ($last['occurred_at']!==null && $row->occurred_at<$last['occurred_at']) ||
                !in_array($row->action,['update','rollback'],true) || (($row->action==='rollback')!==($restored!==null)) ||
                ($restored!==null && (!isset($history[$restored]) || $history[$restored]['tokens']!==$tokens))) throw new ContextDenied();
            $last=['revision'=>$revision,'tokens'=>$tokens,'digest'=>$digest,'occurred_at'=>$row->occurred_at];$history[$revision]=$last;
        }
        return $history;
    }
    private function view(array $s): array {return ['schema'=>1,'revision'=>$s['revision'],'tokens'=>$s['tokens'],'production_authorized'=>false];}
    private function append(ResolvedTenant $a,array $last,array $tokens,int $expected,?int $restored): array
    {
        if ($last['revision']!==$expected || $expected<0 || $expected>=self::MAX_REVISIONS) throw new ContextDenied();
        $tenant=$a->tenantId->value;$revision=$expected+1;$action=$restored===null?'update':'rollback';$at=TenantRows::stamp($this->clock->now());
        if ($last['occurred_at']!==null && $at<$last['occurred_at']) throw new ContextDenied();
        $digest=$this->hash([$tenant,$revision,$tokens,$action,$restored,$a->membershipId->value,$at,$last['digest']]);
        DB::table('dea_brand_versions')->insert(['tenant_id'=>$tenant,'revision'=>$revision,'tokens_json'=>json_encode($tokens,JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE),'action'=>$action,'restored_from'=>$restored,'actor_membership_id'=>$a->membershipId->value,'occurred_at'=>$at,'previous_digest'=>$last['digest'],'digest'=>$digest]);
        return $this->view(['revision'=>$revision,'tokens'=>$tokens]);
    }
    public function publicFixtureTokens(string $host): array
    {
        if (!app()->environment('testing') || config('dea-branding.fixture_enabled')!==true) throw new ContextDenied();
        $host=new \App\Application\Tenancy\HostName($host);
        LegacyHostBoundary::permitProvisioning($host);
        return DB::transaction(function() use ($host): array {
            $row=DB::table('dea_verified_hosts as h')->join('dea_tenants as t','t.id','=','h.tenant_id')
                ->where('h.host',$host->value)->whereNull('h.revoked_at')->where('t.state','active')
                ->where('h.verified_at','<=',TenantRows::stamp($this->clock->now()))
                ->whereNotExists(function($q){$q->selectRaw('1')->from('dea_legacy_migrations as m')->whereColumn('m.tenant_id','t.id');})
                ->select('t.id')->first();
            if (!$row) throw new ContextDenied();
            $history=$this->history($row->id);
            return end($history)['tokens'];
        },3);
    }
    public function read(string $host,#[SensitiveParameter] string $token): array
    {
        return $this->authorized($host,$token,false,function(ResolvedTenant $a): array {
            $h=$this->history($a->tenantId->value);return $this->view(end($h));
        });
    }
    public function update(string $host,#[SensitiveParameter] string $token,int $expected,array $tokens): array
    {
        return $this->authorized($host,$token,true,function(ResolvedTenant $a) use ($expected,$tokens): array {
            $h=$this->history($a->tenantId->value);return $this->append($a,end($h),(new BrandTokens($tokens))->values,$expected,null);
        });
    }
    public function rollback(string $host,#[SensitiveParameter] string $token,int $expected,int $target): array
    {
        return $this->authorized($host,$token,true,function(ResolvedTenant $a) use ($expected,$target): array {
            $h=$this->history($a->tenantId->value);
            if ($target<0 || $target>=$expected || !isset($h[$target])) throw new ContextDenied();
            return $this->append($a,end($h),$h[$target]['tokens'],$expected,$target);
        });
    }
}
