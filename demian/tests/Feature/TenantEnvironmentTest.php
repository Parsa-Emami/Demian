<?php
declare(strict_types=1);
namespace Tests\Feature;

use App\Infrastructure\Tenancy\DatabaseBrandMedia;
use App\Infrastructure\Tenancy\DatabaseTenantBranding;
use App\Infrastructure\Tenancy\DatabaseTenantEnvironment;
use App\Infrastructure\Tenancy\PublicEnvironmentProfile;
use Domain\Tenancy\Branding\BrandTokens;
use Domain\Tenancy\Branding\EnvironmentProfile;
use Domain\Tenancy\Scope;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\Support\Dea21Fixture as F;
use Tests\TestCase;

final class TenantEnvironmentTest extends TestCase
{
    use RefreshDatabase;
    private function contract(): array {return json_decode(file_get_contents(base_path('tests/fixtures/environment-contract.json')),true,16,JSON_THROW_ON_ERROR);}
    private function deny(callable $fn): void {try {$fn();self::fail('Invalid environment accepted.');}catch (\DomainException) {}}
    private function enable(): void {config(['dea-branding.fixture_enabled'=>true,'dea-branding.media_fixture_enabled'=>true,'dea-branding.environment_fixture_enabled'=>true]);}
    private function png(): string
    {
        $im=imagecreatetruecolor(32,32);
        ob_start();try {imagepng($im);return ob_get_contents();}finally {ob_end_clean();imagedestroy($im);}
    }
    public function test_environment_contract_matches_public_profile_and_rejects_gameplay_fields(): void
    {
        $c=$this->contract();self::assertSame(EnvironmentProfile::DEFAULT,$c['default']);self::assertSame('',PublicEnvironmentProfile::encoded());
        foreach ($c['valid'] as $v) self::assertSame($v,(new EnvironmentProfile($v))->values);
        foreach ($c['invalidPatches'] as $patch) $this->deny(fn()=>new EnvironmentProfile(array_replace($c['default'],$patch)));
    }
    public function test_revision_rollback_and_tenant_isolation(): void
    {
        [$a,$oa]=F::tenant(1);[$b,$ob]=F::tenant(2);[, $cashier]=F::cashier($a,$oa,3,'checkout-1');
        $h=$a->host->value;$s=app(DatabaseTenantEnvironment::class);$v=$this->contract()['valid'];
        $this->deny(fn()=>$s->preview($h,$oa));$this->enable();
        self::assertSame(EnvironmentProfile::DEFAULT,$s->preview($h,$oa)['profile']);
        $this->deny(fn()=>$s->update($h,$ob,0,0,$v[0],null));$this->deny(fn()=>$s->update($h,$cashier,0,0,$v[0],null));
        self::assertSame(1,$s->update($h,$oa,0,0,$v[0],null)['revision']);
        $this->deny(fn()=>$s->update($h,$oa,0,0,$v[1],null));
        $s->update($h,$oa,1,0,$v[1],null);
        self::assertSame($v[0],$s->rollback($h,$oa,2,0,1)['profile']);
        self::assertSame(EnvironmentProfile::DEFAULT,$s->rollback($h,$oa,3,0,0)['profile']);
        self::assertSame(0,$s->preview($b->host->value,$ob)['revision']);
        DB::table('dea_environment_versions')->where('tenant_id',$a->tenantId->value)->where('revision',1)->update(['digest'=>str_repeat('0',64)]);
        $this->deny(fn()=>$s->preview($h,$oa));$this->deny(fn()=>$s->update($h,$oa,4,0,$v[0],null));
        self::assertSame(4,DB::table('dea_environment_versions')->count());
    }
    public function test_approved_artwork_is_scoped_and_revocation_or_brand_drift_falls_back(): void
    {
        [$a,$oa]=F::tenant(1);[$b,$ob]=F::tenant(2);$this->enable();$h=$a->host->value;
        $media=app(DatabaseBrandMedia::class);$s=app(DatabaseTenantEnvironment::class);$id=(string)Str::uuid();$v=$this->contract()['valid'][0];
        $asset=$media->upload($h,$oa,$id,'image/png',$this->png(),str_repeat('a',64),true);
        $this->deny(fn()=>$s->update($h,$oa,0,0,$v,$id));
        $media->review(Scope::platform(),$a->tenantId,$id,$asset['sha256'],str_repeat('b',64),true);
        $this->deny(fn()=>$s->update($b->host->value,$ob,0,0,$v,$id));
        $s->update($h,$oa,0,0,$v,$id);$preview=$s->preview($h,$oa);
        self::assertSame($asset['sha256'],$preview['artwork']['sha256']);self::assertFalse($preview['production_authorized']);
        self::assertNull($s->preview($b->host->value,$ob)['artwork']);
        app(DatabaseTenantBranding::class)->update($h,$oa,0,BrandTokens::DEFAULT);
        self::assertSame(EnvironmentProfile::DEFAULT,$s->preview($h,$oa)['profile']);
        $this->deny(fn()=>$s->update($h,$oa,1,0,$v,$id));
        $s->update($h,$oa,1,1,$v,$id);
        $media->review(Scope::platform(),$a->tenantId,$id,$asset['sha256'],str_repeat('c',64),false);
        $preview=$s->preview($h,$oa);self::assertNull($preview['artwork']);self::assertSame(EnvironmentProfile::DEFAULT,$preview['profile']);
        $this->deny(fn()=>$s->rollback($h,$oa,2,1,1));
        self::assertSame(EnvironmentProfile::DEFAULT,$s->rollback($h,$oa,2,1,0)['profile']);
        self::assertSame(3,DB::table('dea_environment_versions')->count());
    }
}
