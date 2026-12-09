<?php
declare(strict_types=1);
namespace App\Infrastructure\Tenancy;

use App\Application\Tenancy\ContextDenied;
use App\Application\Tenancy\ResolvedTenant;
use App\Application\Tenancy\StaffSessionService;
use Domain\Shared\Clock;
use Domain\Tenancy\Branding\EnvironmentProfile;
use Domain\Tenancy\Staff\StaffRole;
use Illuminate\Support\Facades\DB;
use SensitiveParameter;

/** Versioned, tenant-bound presentation configuration. Default-off fixture. */
final readonly class DatabaseTenantEnvironment
{
    private const LIMIT=1000;
    public function __construct(private StaffSessionService $sessions,private DatabaseTenantBranding $branding,private DatabaseBrandMedia $media,private Clock $clock) {}
    private function authorize(string $host,#[SensitiveParameter] string $token,bool $write,callable $fn): mixed
    {
        if (!app()->environment('testing') || config('dea-branding.environment_fixture_enabled')!==true ||
            config('dea-branding.fixture_enabled')!==true || config('dea-branding.media_fixture_enabled')!==true) throw new ContextDenied();
        return DB::transaction(function() use ($host,$token,$write,$fn): mixed {
            $a=$this->sessions->authenticate($host,$token);
            if ($a->branchId!==null || !in_array($a->role,[StaffRole::OrganizationOwner,StaffRole::OrganizationAdmin],true) ||
                ($write && $a->role!==StaffRole::OrganizationOwner)) throw new ContextDenied();
            $t=DB::table('dea_tenants')->where('id',$a->tenantId->value)->where('state','active')->lockForUpdate()->first();
            if (!$t || (int)$t->revision!==$a->tenantRevision || DB::table('dea_legacy_migrations')->where('tenant_id',$a->tenantId->value)->exists()) throw new ContextDenied();
            return $fn($a);
        },3);
    }
    private function digest(array $v): string {return hash('sha256',json_encode($v,JSON_THROW_ON_ERROR));}
    private function history(ResolvedTenant $a): array
    {
        $rows=DB::table('dea_environment_versions')->where('tenant_id',$a->tenantId->value)->orderBy('revision')->limit(self::LIMIT+1)->get();
        if ($rows->count()>self::LIMIT) throw new ContextDenied();
        $history=[0=>['revision'=>0,'brand_revision'=>null,'profile'=>EnvironmentProfile::DEFAULT,'asset_id'=>null,'asset_sha'=>null,'occurred_at'=>null,'digest'=>null]];
        $last=$history[0];
        foreach ($rows as $r) {
            $profile=(new EnvironmentProfile(json_decode($r->profile_json,true,8,JSON_THROW_ON_ERROR)))->values;
            $v=['tenant_id'=>$r->tenant_id,'revision'=>(int)$r->revision,'brand_revision'=>(int)$r->brand_revision,'profile'=>$profile,'asset_id'=>$r->asset_id,'asset_sha'=>$r->asset_sha,'action'=>$r->action,'restored_from'=>$r->restored_from===null?null:(int)$r->restored_from,'actor_membership_id'=>$r->actor_membership_id,'occurred_at'=>$r->occurred_at,'previous_digest'=>$r->previous_digest];
            TenantRows::parseTimestamp($v['occurred_at']);
            if ($v['revision']!==$last['revision']+1 || $v['previous_digest']!==$last['digest'] || !hash_equals($r->digest,$this->digest($v)) ||
                ($last['occurred_at']!==null && $v['occurred_at']<$last['occurred_at']) || ($v['asset_id']===null)!==($v['asset_sha']===null) ||
                ($v['asset_sha']!==null && !preg_match('/\A[0-9a-f]{64}\z/D',$v['asset_sha'])) ||
                !in_array($v['action'],['update','rollback'],true) || ($v['action']==='rollback')!==($v['restored_from']!==null)) throw new ContextDenied();
            if ($v['restored_from']!==null) {
                $target=$history[$v['restored_from']]??null;
                if (!$target || $target['profile']!==$profile || $target['asset_id']!==$v['asset_id'] || $target['asset_sha']!==$v['asset_sha']) throw new ContextDenied();
            }
            $last=$v+['digest'=>$r->digest];$history[$v['revision']]=$last;
        }
        return $history;
    }
    private function append(ResolvedTenant $a,array $last,int $expected,int $brandRevision,array $profile,?string $assetId,?string $assetSha,?int $restore): array
    {
        if ($last['revision']!==$expected || $expected<0 || $expected>=self::LIMIT) throw new ContextDenied();
        $at=TenantRows::stamp($this->clock->now());
        if ($last['occurred_at']!==null && $at<$last['occurred_at']) throw new ContextDenied();
        $v=['tenant_id'=>$a->tenantId->value,'revision'=>$expected+1,'brand_revision'=>$brandRevision,'profile'=>$profile,'asset_id'=>$assetId,'asset_sha'=>$assetSha,'action'=>$restore===null?'update':'rollback','restored_from'=>$restore,'actor_membership_id'=>$a->membershipId->value,'occurred_at'=>$at,'previous_digest'=>$last['digest']];
        $row=$v;unset($row['profile']);$row['profile_json']=json_encode($profile,JSON_THROW_ON_ERROR);
        DB::table('dea_environment_versions')->insert($row+['digest'=>$this->digest($v)]);
        return ['revision'=>$v['revision'],'brand_revision'=>$brandRevision,'profile'=>$profile,'asset_id'=>$assetId,'production_authorized'=>false];
    }
    public function update(string $host,#[SensitiveParameter] string $token,int $expected,int $brandRevision,array $input,?string $assetId): array
    {
        $profile=(new EnvironmentProfile($input))->values;
        return $this->authorize($host,$token,true,function(ResolvedTenant $a) use ($host,$token,$expected,$brandRevision,$profile,$assetId): array {
            $brand=$this->branding->read($host,$token);$history=$this->history($a);
            if ($brandRevision!==$brand['revision']) throw new ContextDenied();
            $asset=$assetId===null?null:$this->media->approvedAsset($host,$token,$assetId);
            if ($assetId!==null && !$asset) throw new ContextDenied();
            return $this->append($a,end($history),$expected,$brandRevision,$profile,$assetId,$asset['sha256']??null,null);
        });
    }
    public function rollback(string $host,#[SensitiveParameter] string $token,int $expected,int $brandRevision,int $target): array
    {
        return $this->authorize($host,$token,true,function(ResolvedTenant $a) use ($host,$token,$expected,$brandRevision,$target): array {
            $brand=$this->branding->read($host,$token);$history=$this->history($a);
            if ($brandRevision!==$brand['revision'] || $target<0 || $target>=$expected || !isset($history[$target])) throw new ContextDenied();
            $v=$history[$target];$asset=$v['asset_id']===null?null:$this->media->approvedAsset($host,$token,$v['asset_id']);
            if ($v['asset_id']!==null && (!$asset || !hash_equals($v['asset_sha'],$asset['sha256']))) throw new ContextDenied();
            return $this->append($a,end($history),$expected,$brandRevision,$v['profile'],$v['asset_id'],$v['asset_sha'],$target);
        });
    }
    public function preview(string $host,#[SensitiveParameter] string $token): array
    {
        return $this->authorize($host,$token,false,function(ResolvedTenant $a) use ($host,$token): array {
            $brand=$this->branding->read($host,$token);$history=$this->history($a);$last=end($history);
            $result=['schema'=>1,'revision'=>$last['revision'],'brand_revision'=>$brand['revision'],'profile'=>EnvironmentProfile::DEFAULT,'artwork'=>null,'production_authorized'=>false];
            if ($last['brand_revision']!==$brand['revision']) return $result;
            $result['profile']=$last['profile'];
            if ($last['asset_id']!==null) {
                $asset=$this->media->approvedAsset($host,$token,$last['asset_id']);
                if ($asset===null) return array_replace($result,['profile'=>EnvironmentProfile::DEFAULT]);
                if (!hash_equals($last['asset_sha'],$asset['sha256'])) throw new ContextDenied();
                $result['artwork']=$asset;
            }
            return $result;
        });
    }
}
