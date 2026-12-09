<?php
declare(strict_types=1);
namespace App\Infrastructure\Tenancy;

use App\Application\Tenancy\ContextDenied;
use App\Application\Tenancy\ResolvedTenant;
use App\Application\Tenancy\StaffSessionService;
use Domain\Shared\Clock;
use Domain\Tenancy\Branding\CharacterCatalog;
use Domain\Tenancy\Scope;
use Domain\Tenancy\Staff\StaffRole;
use Domain\Tenancy\TenantId;
use Illuminate\Support\Facades\DB;
use SensitiveParameter;

final readonly class DatabaseTenantCharacterCatalog
{
    private const LIMIT=1000;
    public function __construct(private StaffSessionService $sessions,private DatabaseTenantEnvironment $environment,private CharacterPackInspector $packs,private Clock $clock) {}
    private function gate(): void
    {
        if (!app()->environment('testing') || config('dea-branding.character_catalog_fixture_enabled')!==true || config('dea-branding.environment_fixture_enabled')!==true || config('dea-branding.fixture_enabled')!==true || config('dea-branding.media_fixture_enabled')!==true) throw new ContextDenied();
    }
    private function lock(TenantId $t): object
    {
        $row=DB::table('dea_tenants')->where('id',$t->value)->where('state','active')->lockForUpdate()->first();
        if (!$row || DB::table('dea_legacy_migrations')->where('tenant_id',$t->value)->exists()) throw new ContextDenied();
        return $row;
    }
    private function authorized(string $host,#[SensitiveParameter] string $token,bool $write,callable $fn): mixed
    {
        $this->gate();
        return DB::transaction(function() use ($host,$token,$write,$fn): mixed {
            $a=$this->sessions->authenticate($host,$token);
            if ($a->branchId!==null || !in_array($a->role,[StaffRole::OrganizationOwner,StaffRole::OrganizationAdmin],true) ||
                ($write && $a->role!==StaffRole::OrganizationOwner) || (int)$this->lock($a->tenantId)->revision!==$a->tenantRevision) throw new ContextDenied();
            return $fn($a);
        },3);
    }
    private function digest(array $v): string {return hash('sha256',json_encode($v,JSON_THROW_ON_ERROR));}
    private function sha(string $v): void
    {
        if (!preg_match('/\A[0-9a-f]{64}\z/D',$v) || $v===str_repeat('0',64)) throw new ContextDenied();
    }
    private function reviewHistory(TenantId $t,string $slug): ?array
    {
        $rows=DB::table('dea_character_pack_reviews')->where('tenant_id',$t->value)->where('slug',$slug)->orderBy('revision')->limit(101)->get();
        if ($rows->count()>100) throw new ContextDenied();
        $last=null;
        foreach ($rows as $r) {
            $v=['tenant_id'=>$r->tenant_id,'slug'=>$r->slug,'revision'=>(int)$r->revision,'pack_digest'=>$r->pack_digest,'rights_digest'=>$r->rights_digest,'art_review_digest'=>$r->art_review_digest,'state'=>$r->state,'occurred_at'=>$r->occurred_at,'previous_digest'=>$r->previous_digest];
            foreach (['pack_digest','rights_digest','art_review_digest'] as $k) $this->sha($v[$k]);
            TenantRows::parseTimestamp($v['occurred_at']);
            if ($v['revision']!==($last['revision']??0)+1 || $v['previous_digest']!==($last['digest']??null) || !hash_equals($r->digest,$this->digest($v)) ||
                !in_array($v['state'],['approved','revoked'],true) || ($last && $v['occurred_at']<$last['occurred_at'])) throw new ContextDenied();
            $last=$v+['digest'=>$r->digest];
        }
        return $last;
    }
    /** Trusted fixture review: external rights and human DCS decision still required in production. */
    public function review(Scope $platform,TenantId $t,string $slug,int $expected,string $packDigest,string $rightsDigest,string $artDigest,bool $approve): array
    {
        $platform->requirePlatform();$this->gate();foreach ([$packDigest,$rightsDigest,$artDigest] as $v) $this->sha($v);
        if (!preg_match('/\A[a-z][a-z0-9-]{0,31}\z/D',$slug)) throw new ContextDenied();
        return DB::transaction(function() use ($t,$slug,$expected,$packDigest,$rightsDigest,$artDigest,$approve): array {
            $this->lock($t);$last=$this->reviewHistory($t,$slug);
            if ($expected!==($last['revision']??0) || $expected<0 || $expected>=100) throw new ContextDenied();
            if ($approve) {
                if (DB::table('dea_character_pack_reviews')->where('tenant_id',$t->value)->where('slug',$slug)->where('pack_digest',$packDigest)->where('state','revoked')->exists()) throw new ContextDenied();
                if (!hash_equals($packDigest,$this->packs->inspect($slug)['digest']) || ($last && $last['pack_digest']===$packDigest && $last['state']==='revoked')) throw new ContextDenied();
            } elseif (!$last || $last['state']!=='approved' || $last['pack_digest']!==$packDigest || $last['rights_digest']!==$rightsDigest) throw new ContextDenied();
            $at=TenantRows::stamp($this->clock->now());if ($last && $at<$last['occurred_at']) throw new ContextDenied();
            $v=['tenant_id'=>$t->value,'slug'=>$slug,'revision'=>$expected+1,'pack_digest'=>$packDigest,'rights_digest'=>$rightsDigest,'art_review_digest'=>$artDigest,'state'=>$approve?'approved':'revoked','occurred_at'=>$at,'previous_digest'=>$last['digest']??null];
            DB::table('dea_character_pack_reviews')->insert($v+['digest'=>$this->digest($v)]);
            return $v+['production_authorized'=>false];
        },3);
    }
    private function history(TenantId $t): array
    {
        $rows=DB::table('dea_character_catalog_versions')->where('tenant_id',$t->value)->orderBy('revision')->limit(self::LIMIT+1)->get();
        if ($rows->count()>self::LIMIT) throw new ContextDenied();
        $history=[0=>['revision'=>0,'entries'=>[],'digest'=>null,'occurred_at'=>null]];$last=$history[0];
        foreach ($rows as $r) {
            $entries=json_decode($r->entries_json,true,16,JSON_THROW_ON_ERROR);
            if (!is_array($entries) || !array_is_list($entries) || count($entries)>CharacterCatalog::LIMIT) throw new ContextDenied();
            $seen=[];
            foreach ($entries as $e) {
                if (!is_array($e) || array_keys($e)!==['slug','pack_digest','review_revision'] || !is_string($e['slug']) || !preg_match('/\A[a-z][a-z0-9-]{0,31}\z/D',$e['slug']) || isset($seen[$e['slug']]) || !is_int($e['review_revision']) || $e['review_revision']<1) throw new ContextDenied();
                $this->sha($e['pack_digest']);$seen[$e['slug']]=true;
            }
            $v=['tenant_id'=>$r->tenant_id,'revision'=>(int)$r->revision,'brand_revision'=>(int)$r->brand_revision,'environment_revision'=>(int)$r->environment_revision,'entries'=>$entries,'restored_from'=>$r->restored_from===null?null:(int)$r->restored_from,'actor_membership_id'=>$r->actor_membership_id,'occurred_at'=>$r->occurred_at,'previous_digest'=>$r->previous_digest];
            TenantRows::parseTimestamp($v['occurred_at']);
            if ($v['revision']!==$last['revision']+1 || $v['previous_digest']!==$last['digest'] || !hash_equals($r->digest,$this->digest($v)) ||
                ($last['occurred_at']!==null && $v['occurred_at']<$last['occurred_at']) ||
                ($v['restored_from']!==null && (!isset($history[$v['restored_from']]) || $history[$v['restored_from']]['entries']!==$entries))) throw new ContextDenied();
            $last=$v+['digest'=>$r->digest];$history[$v['revision']]=$last;
        }
        return $history;
    }
    private function approved(TenantId $t,string $slug): array
    {
        $review=$this->reviewHistory($t,$slug);$pack=$this->packs->inspect($slug);
        if (!$review || $review['state']!=='approved' || !hash_equals($review['pack_digest'],$pack['digest'])) throw new ContextDenied();
        return ['slug'=>$slug,'pack_digest'=>$pack['digest'],'review_revision'=>$review['revision']];
    }
    private function append(ResolvedTenant $a,array $last,int $expected,int $brand,int $env,array $entries,?int $restore): array
    {
        if ($expected!==$last['revision'] || $expected<0 || $expected>=self::LIMIT) throw new ContextDenied();
        $at=TenantRows::stamp($this->clock->now());if ($last['occurred_at']!==null && $at<$last['occurred_at']) throw new ContextDenied();
        $v=['tenant_id'=>$a->tenantId->value,'revision'=>$expected+1,'brand_revision'=>$brand,'environment_revision'=>$env,'entries'=>$entries,'restored_from'=>$restore,'actor_membership_id'=>$a->membershipId->value,'occurred_at'=>$at,'previous_digest'=>$last['digest']];
        $row=$v;unset($row['entries']);$row['entries_json']=json_encode($entries,JSON_THROW_ON_ERROR);
        DB::table('dea_character_catalog_versions')->insert($row+['digest'=>$this->digest($v)]);
        return ['revision'=>$v['revision'],'entries'=>$entries,'production_authorized'=>false];
    }
    public function update(string $host,#[SensitiveParameter] string $token,int $expected,int $brand,int $env,array $slugs): array
    {
        $catalog=new CharacterCatalog($slugs,array_keys($this->packs->installed()));
        return $this->authorized($host,$token,true,function(ResolvedTenant $a) use ($host,$token,$expected,$brand,$env,$catalog): array {
            $current=$this->environment->preview($host,$token);$history=$this->history($a->tenantId);
            if ($current['revision']!==$env || $current['brand_revision']!==$brand) throw new ContextDenied();
            $entries=[];foreach ($catalog->slugs as $slug) $entries[]=$this->approved($a->tenantId,$slug);
            return $this->append($a,end($history),$expected,$brand,$env,$entries,null);
        });
    }
    public function rollback(string $host,#[SensitiveParameter] string $token,int $expected,int $brand,int $env,int $target): array
    {
        return $this->authorized($host,$token,true,function(ResolvedTenant $a) use ($host,$token,$expected,$brand,$env,$target): array {
            $current=$this->environment->preview($host,$token);$history=$this->history($a->tenantId);
            if ($current['revision']!==$env || $current['brand_revision']!==$brand || $target<0 || $target>=$expected || !isset($history[$target])) throw new ContextDenied();
            $entries=$history[$target]['entries'];
            foreach ($entries as $e) if ($this->approved($a->tenantId,$e['slug'])!==$e) throw new ContextDenied();
            return $this->append($a,end($history),$expected,$brand,$env,$entries,$target);
        });
    }
    public function preview(string $host,#[SensitiveParameter] string $token): array
    {
        return $this->authorized($host,$token,false,function(ResolvedTenant $a) use ($host,$token): array {
            $current=$this->environment->preview($host,$token);$h=$this->history($a->tenantId);$last=end($h);
            $out=['schema'=>1,'revision'=>$last['revision'],'brand_revision'=>$current['brand_revision'],'environment_revision'=>$current['revision'],'slugs'=>[],'fallback'=>true,'production_authorized'=>false];
            if (!$last['revision'] || $last['brand_revision']!==$current['brand_revision'] || $last['environment_revision']!==$current['revision']) return $out;
            foreach ($last['entries'] as $e) {
                try {if ($this->approved($a->tenantId,$e['slug'])!==$e) return $out;}
                catch (\DomainException|\JsonException) {return $out;}
            }
            return array_replace($out,['slugs'=>array_column($last['entries'],'slug'),'fallback'=>!$last['entries']]);
        });
    }
}
