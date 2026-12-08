<?php
declare(strict_types=1);
namespace Tests\Feature;

use App\Http\Tenancy\TenantBrandMediaController;
use App\Infrastructure\Tenancy\DatabaseBrandMedia;
use App\Infrastructure\Tenancy\DatabaseTenantBranding;
use App\Infrastructure\Tenancy\BrandMedia\SafeBrandImage;
use Domain\Tenancy\Branding\BrandTokens;
use Domain\Tenancy\Scope;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Str;
use Tests\Support\Dea21Fixture as F;
use Tests\TestCase;

final class TenantBrandMediaTest extends TestCase
{
    use RefreshDatabase;
    private function deny(callable $f): void {try {$f();self::fail('Invalid media accepted.');} catch (\DomainException) {}}
    private function png(int $w=32,int $h=32): string
    {
        $im=imagecreatetruecolor($w,$h);imagefilledrectangle($im,0,0,$w-1,$h-1,imagecolorallocate($im,200,100,20));
        ob_start();try {imagepng($im);return ob_get_contents();} finally {ob_end_clean();imagedestroy($im);}
    }
    public function test_raster_normalization_rejects_svg_mime_mismatch_oversize_and_trailing_bytes(): void
    {
        $png=$this->png();$v=SafeBrandImage::normalize($png,'image/png');
        self::assertSame(32,$v['width']);self::assertSame(hash('sha256',$v['bytes']),$v['sha256']);SafeBrandImage::validatePng($v['bytes']);
        foreach ([['<svg onload="alert(1)"/>','image/svg+xml'],['<svg/>','image/png'],[$png,'image/jpeg'],[$png.'<?php echo 1; ?>','image/png'],[$this->png(513,1),'image/png'],[str_repeat('a',524289),'image/png'],[substr($png,0,-1),'image/png']] as [$bytes,$mime]) $this->deny(fn()=>SafeBrandImage::normalize($bytes,$mime));
        $im=imagecreatetruecolor(12,12);ob_start();try {imagejpeg($im);$jpeg=ob_get_contents();} finally {ob_end_clean();imagedestroy($im);}
        self::assertSame(12,SafeBrandImage::normalize($jpeg,'image/jpeg')['width']);
        $this->deny(fn()=>SafeBrandImage::normalize($jpeg.'x','image/jpeg'));
    }
    public function test_rights_review_selection_revocation_and_stale_brand_are_scoped(): void
    {
        [$a,$oa]=F::tenant(1);[$b,$ob]=F::tenant(2);[, $cashier]=F::cashier($a,$oa,3,'checkout-1');
        $m=app(DatabaseBrandMedia::class);$h=$a->host->value;$id=(string)Str::uuid();$png=$this->png();$rights=str_repeat('a',64);$review=str_repeat('b',64);
        $this->deny(fn()=>$m->upload($h,$oa,$id,'image/png',$png,$rights,true));
        config(['dea-branding.fixture_enabled'=>true,'dea-branding.media_fixture_enabled'=>true]);
        $this->deny(fn()=>$m->upload($h,$oa,$id,'image/png',$png,$rights,false));
        $this->deny(fn()=>$m->upload($h,$ob,$id,'image/png',$png,$rights,true));
        $this->deny(fn()=>$m->upload($h,$cashier,$id,'image/png',$png,$rights,true));
        $v=$m->upload($h,$oa,$id,'image/png',$png,$rights,true);self::assertSame('pending',$v['state']);
        self::assertSame($v,$m->upload($h,$oa,$id,'image/png',$png,$rights,true));
        $this->deny(fn()=>$m->select($h,$oa,0,0,$id,'system-sans'));
        $this->deny(fn()=>$m->review(Scope::tenant($a->tenantId),$a->tenantId,$id,$v['sha256'],$review,true));
        $this->deny(fn()=>$m->review(Scope::platform(),$b->tenantId,$id,$v['sha256'],$review,true));
        $approved=$m->review(Scope::platform(),$a->tenantId,$id,$v['sha256'],$review,true);self::assertSame('approved',$approved['state']);
        $this->deny(fn()=>$m->select($b->host->value,$ob,0,0,$id,'system-sans'));
        $this->deny(fn()=>$m->select($h,$oa,0,0,$id,'url(https://evil.example/font)'));
        self::assertSame(1,$m->select($h,$oa,0,0,$id,'system-serif')['revision']);
        $preview=$m->preview($h,$oa);self::assertSame($v['sha256'],$preview['logo']['sha256']);self::assertSame('system-serif',$preview['font']);
        self::assertNull($m->preview($b->host->value,$ob)['logo']);
        $this->deny(fn()=>$m->select($h,$oa,0,0,null,'default'));
        app(DatabaseTenantBranding::class)->update($h,$oa,0,BrandTokens::DEFAULT);
        self::assertNull($m->preview($h,$oa)['logo']);self::assertSame('default',$m->preview($h,$oa)['font']);
        $m->select($h,$oa,1,1,$id,'vazirmatn');
        $m->review(Scope::platform(),$a->tenantId,$id,$v['sha256'],str_repeat('c',64),false);
        self::assertNull($m->preview($h,$oa)['logo']);$this->deny(fn()=>$m->select($h,$oa,2,1,$id,'default'));
        self::assertSame(2,DB::table('dea_brand_media_reviews')->count());self::assertSame(2,DB::table('dea_brand_media_versions')->count());
        DB::table('dea_brand_media')->where('tenant_id',$a->tenantId->value)->where('id',$id)->update(['bytes_base64'=>'AAAA']);
        $this->deny(fn()=>$m->preview($h,$oa));
    }
    public function test_fixture_http_is_private_and_rejects_foreign_selectors(): void
    {
        [$a,$owner]=F::tenant(1);config(['dea-branding.fixture_enabled'=>true,'dea-branding.media_fixture_enabled'=>true]);
        Route::match(['GET','POST'],'/_dea36-fixture/media',TenantBrandMediaController::class);
        $url='https://'.$a->host->value.'/_dea36-fixture/media';$headers=['Authorization'=>'Bearer '.$owner,'Accept'=>'application/json'];
        $this->get($url,$headers)->assertOk()->assertJsonPath('font','default')->assertHeader('Vary','Authorization, Host');
        $this->get($url.'?tenant_id=other',$headers)->assertForbidden();
        $body=['action'=>'upload','id'=>(string)Str::uuid(),'mime'=>'image/png','base64'=>base64_encode($this->png()),'rights_digest'=>str_repeat('a',64),'attested'=>true];
        $this->postJson($url,$body,$headers)->assertOk()->assertJsonPath('state','pending')->assertJsonMissingPath('bytes_base64');
        $this->postJson($url,array_replace($body,['base64'=>'<svg/>']),$headers)->assertForbidden();
        config(['dea-branding.media_fixture_enabled'=>false]);$this->get($url,$headers)->assertForbidden();
    }
}
