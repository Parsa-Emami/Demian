<?php
declare(strict_types=1);
namespace App\Infrastructure\Tenancy;

use App\Application\Tenancy\ContextDenied;
use App\Application\Tenancy\ResolvedTenant;
use App\Application\Tenancy\StaffSessionService;
use App\Infrastructure\Tenancy\BrandMedia\SafeBrandImage;
use Domain\Shared\Clock;
use Domain\Tenancy\Branding\BrandTypography;
use Domain\Tenancy\Scope;
use Domain\Tenancy\Staff\StaffRole;
use Domain\Tenancy\TenantId;
use Illuminate\Support\Facades\DB;
use SensitiveParameter;

/** Small bounded database-backed logos: atomic metadata/bytes; no filesystem or cloud dependency. */
final readonly class DatabaseBrandMedia
{
    private const LIMIT=16;
    public function __construct(private StaffSessionService $sessions,private DatabaseTenantBranding $branding,private Clock $clock) {}
    private function gate(): void
    {
        if (!app()->environment('testing') || config('dea-branding.fixture_enabled')!==true || config('dea-branding.media_fixture_enabled')!==true) throw new ContextDenied();
    }
    private function lock(TenantId $tenant): object
    {
        $row=DB::table('dea_tenants')->where('id',$tenant->value)->where('state','active')->lockForUpdate()->first();
        if (!$row || DB::table('dea_legacy_migrations')->where('tenant_id',$tenant->value)->exists()) throw new ContextDenied();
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
    private function uuid(string $id): void
    {
        if (!preg_match('/\A[0-9a-f]{8}-[0-9a-f]{4}-[47][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\z/D',$id)) throw new ContextDenied();
    }
    private function sha(string $digest): void
    {
        if (!preg_match('/\A[0-9a-f]{64}\z/D',$digest) || $digest===str_repeat('0',64)) throw new ContextDenied();
    }
    private function assets(TenantId $t) {return DB::table('dea_brand_media')->where('tenant_id',$t->value);}
    private function selections(TenantId $t) {return DB::table('dea_brand_media_versions')->where('tenant_id',$t->value);}
    private function digest(array $data): string {return hash('sha256',json_encode($data,JSON_THROW_ON_ERROR));}
    private function asset(object $r): array
    {
        $bytes=base64_decode($r->bytes_base64,true);
        $this->sha($r->sha256);$this->sha($r->rights_digest);
        if ($bytes===false || base64_encode($bytes)!==$r->bytes_base64 || strlen($bytes)!==(int)$r->size_bytes ||
            !hash_equals($r->sha256,hash('sha256',$bytes))) throw new ContextDenied();
        SafeBrandImage::validatePng($bytes);
        $size=unpack('Nwidth/Nheight',substr($bytes,16,8));
        if ($size['width']!==(int)$r->width || $size['height']!==(int)$r->height ||
            !in_array($r->state,['pending','approved','revoked'],true) ||
            (($r->state==='pending')!==($r->review_digest===null))) throw new ContextDenied();
        if ($r->review_digest!==null) $this->sha($r->review_digest);
        $data=['tenant_id'=>$r->tenant_id,'id'=>$r->id,'sha256'=>$r->sha256,'rights_digest'=>$r->rights_digest,'width'=>(int)$r->width,'height'=>(int)$r->height,'size_bytes'=>(int)$r->size_bytes,'state'=>$r->state,'review_digest'=>$r->review_digest,'created_at'=>$r->created_at,'changed_at'=>$r->changed_at,'actor_membership_id'=>$r->actor_membership_id];
        TenantRows::parseTimestamp($data['created_at']);TenantRows::parseTimestamp($data['changed_at']);
        if ($data['changed_at']<$data['created_at'] || !hash_equals($r->record_digest,$this->digest($data))) throw new ContextDenied();
        $reviews=DB::table('dea_brand_media_reviews')->where('tenant_id',$r->tenant_id)->where('asset_id',$r->id)->get()->keyBy('state');
        $latest=$reviews->get($data['state']);
        if (($data['state']==='pending' && $reviews->count()!==0) ||
            ($data['state']==='approved' && $reviews->count()!==1) ||
            ($data['state']!=='pending' && (!$latest || $latest->review_digest!==$data['review_digest'] || $latest->occurred_at!==$data['changed_at']))) throw new ContextDenied();
        foreach ($reviews as $review) {
            $this->sha($review->review_digest);TenantRows::parseTimestamp($review->occurred_at);
            if ($review->occurred_at<$data['created_at'] || $review->occurred_at>$data['changed_at']) throw new ContextDenied();
        }
        return $data+['bytes_base64'=>$r->bytes_base64];
    }
    public function upload(string $host,#[SensitiveParameter] string $token,string $id,string $mime,#[SensitiveParameter] string $bytes,string $rightsDigest,bool $attested): array
    {
        $this->uuid($id);$this->sha($rightsDigest);if (!$attested) throw new ContextDenied();
        return $this->authorized($host,$token,true,function(ResolvedTenant $a) use ($id,$mime,$bytes,$rightsDigest): array {
            $image=SafeBrandImage::normalize($bytes,$mime);$q=$this->assets($a->tenantId);
            $old=(clone $q)->where('id',$id)->first();
            if ($old) {
                $v=$this->asset($old);
                if ($v['sha256']!==$image['sha256'] || $v['rights_digest']!==$rightsDigest) throw new ContextDenied();
                return array_diff_key($v,['bytes_base64'=>true]);
            }
            if ($q->count()>=self::LIMIT) throw new ContextDenied();
            $at=TenantRows::stamp($this->clock->now());
            $data=['tenant_id'=>$a->tenantId->value,'id'=>$id,'sha256'=>$image['sha256'],'rights_digest'=>$rightsDigest,'width'=>$image['width'],'height'=>$image['height'],'size_bytes'=>$image['size'],'state'=>'pending','review_digest'=>null,'created_at'=>$at,'changed_at'=>$at,'actor_membership_id'=>$a->membershipId->value];
            DB::table('dea_brand_media')->insert($data+['bytes_base64'=>base64_encode($image['bytes']),'record_digest'=>$this->digest($data)]);
            return $data;
        });
    }
    /** Explicit trusted fixture review decision, not verification of intellectual property ownership. */
    public function review(Scope $platform,TenantId $tenant,string $id,string $expectedSha,string $reviewDigest,bool $approve): array
    {
        $platform->requirePlatform();$this->gate();$this->uuid($id);$this->sha($expectedSha);$this->sha($reviewDigest);
        return DB::transaction(function() use ($tenant,$id,$expectedSha,$reviewDigest,$approve): array {
            $this->lock($tenant);$q=$this->assets($tenant)->where('id',$id);$row=(clone $q)->first();
            if (!$row) throw new ContextDenied();
            $v=$this->asset($row);$data=array_diff_key($v,['bytes_base64'=>true]);
            $target=$approve?'approved':'revoked';
            if ($data['sha256']!==$expectedSha || ($data['state']===$target && $data['review_digest']!==$reviewDigest)) throw new ContextDenied();
            if ($data['state']===$target) return $data;
            if ($data['state']==='revoked' || ($approve && $data['state']!=='pending')) throw new ContextDenied();
            $at=TenantRows::stamp($this->clock->now());if ($at<$data['changed_at']) throw new ContextDenied();
            $data['state']=$target;$data['review_digest']=$reviewDigest;$data['changed_at']=$at;
            $q->update(['state'=>$target,'review_digest'=>$reviewDigest,'changed_at'=>$at,'record_digest'=>$this->digest($data)]);
            DB::table('dea_brand_media_reviews')->insert(['tenant_id'=>$tenant->value,'asset_id'=>$id,'state'=>$target,'review_digest'=>$reviewDigest,'occurred_at'=>$at]);
            return $data;
        },3);
    }
    private function current(TenantId $t): ?array
    {
        $rows=$this->selections($t)->orderBy('revision')->limit(1001)->get();
        if ($rows->count()>1000) throw new ContextDenied();
        $last=null;
        foreach ($rows as $r) {
            $font=(new BrandTypography($r->font))->font;
            $v=['tenant_id'=>$r->tenant_id,'revision'=>(int)$r->revision,'brand_revision'=>(int)$r->brand_revision,'asset_id'=>$r->asset_id,'font'=>$font,'actor_membership_id'=>$r->actor_membership_id,'occurred_at'=>$r->occurred_at,'previous_digest'=>$r->previous_digest];
            TenantRows::parseTimestamp($v['occurred_at']);
            if ($v['revision']!==($last['revision']??0)+1 || $v['previous_digest']!==($last['digest']??null) ||
                !hash_equals($r->digest,$this->digest($v)) || ($last && $v['occurred_at']<$last['occurred_at'])) throw new ContextDenied();
            $last=$v+['digest'=>$r->digest];
        }
        return $last;
    }
    public function select(string $host,#[SensitiveParameter] string $token,int $expected,int $brandRevision,?string $assetId,string $font): array
    {
        $font=(new BrandTypography($font))->font;if ($assetId!==null) $this->uuid($assetId);
        return $this->authorized($host,$token,true,function(ResolvedTenant $a) use ($host,$token,$expected,$brandRevision,$assetId,$font): array {
            $brand=$this->branding->read($host,$token);$last=$this->current($a->tenantId);
            if ($expected!==($last['revision']??0) || $expected<0 || $expected>=1000 || $brandRevision!==$brand['revision']) throw new ContextDenied();
            if ($assetId!==null) {
                $row=$this->assets($a->tenantId)->where('id',$assetId)->first();
                if (!$row || $this->asset($row)['state']!=='approved') throw new ContextDenied();
            }
            $at=TenantRows::stamp($this->clock->now());if ($last && $at<$last['occurred_at']) throw new ContextDenied();
            $v=['tenant_id'=>$a->tenantId->value,'revision'=>$expected+1,'brand_revision'=>$brandRevision,'asset_id'=>$assetId,'font'=>$font,'actor_membership_id'=>$a->membershipId->value,'occurred_at'=>$at,'previous_digest'=>$last['digest']??null];
            DB::table('dea_brand_media_versions')->insert($v+['digest'=>$this->digest($v)]);
            return ['revision'=>$v['revision'],'brand_revision'=>$brandRevision,'asset_id'=>$assetId,'font'=>$font,'production_authorized'=>false];
        });
    }
    public function preview(string $host,#[SensitiveParameter] string $token): array
    {
        return $this->authorized($host,$token,false,function(ResolvedTenant $a) use ($host,$token): array {
            $brand=$this->branding->read($host,$token);$last=$this->current($a->tenantId);
            $result=['schema'=>1,'revision'=>$last['revision']??0,'brand_revision'=>$brand['revision'],'font'=>'default','logo'=>null,'production_authorized'=>false];
            if (!$last || $last['brand_revision']!==$brand['revision']) return $result;
            $result['font']=$last['font'];
            if ($last['asset_id']!==null) {
                $row=$this->assets($a->tenantId)->where('id',$last['asset_id'])->first();
                if (!$row) throw new ContextDenied();
                $v=$this->asset($row);
                if ($v['state']==='approved') $result['logo']=['mime'=>'image/png','sha256'=>$v['sha256'],'base64'=>$v['bytes_base64']];
            }
            return $result;
        });
    }

    /** Internal authenticated preview, only an approved, tenant-owned raster. */
    public function approvedAsset(string $host,#[SensitiveParameter] string $token,string $id): ?array
    {
        $this->uuid($id);
        return $this->authorized($host,$token,false,function(ResolvedTenant $a) use ($id): ?array {
            $row=$this->assets($a->tenantId)->where('id',$id)->first();
            if (!$row) throw new ContextDenied();
            $v=$this->asset($row);
            return $v['state']==='approved'?['mime'=>'image/png','sha256'=>$v['sha256'],'base64'=>$v['bytes_base64']]:null;
        });
    }
}
