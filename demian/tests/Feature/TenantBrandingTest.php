<?php
declare(strict_types=1);
namespace Tests\Feature;

use App\Http\Tenancy\TenantBrandingController;
use App\Infrastructure\Tenancy\DatabaseTenantBranding;
use Domain\Tenancy\Branding\BrandTokens;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;
use Tests\Support\Dea21Fixture as F;
use Tests\TestCase;

final class TenantBrandingTest extends TestCase
{
    use RefreshDatabase;
    private function contract(): array {return json_decode(file_get_contents(base_path('tests/fixtures/branding-contract.json')),true,16,JSON_THROW_ON_ERROR);}
    private function deny(callable $f): void {try {$f();self::fail('Invalid branding accepted.');} catch (\DomainException) {}}
    public function test_default_public_profile_is_disabled(): void
    {
        self::assertSame('',\App\Infrastructure\Tenancy\PublicBrandProfile::encoded());
    }
    public function test_shared_token_contract_and_wcag_thresholds(): void
    {
        $c=$this->contract();self::assertSame($c['default'],BrandTokens::DEFAULT);
        foreach ($c['valid'] as $tokens) self::assertSame($tokens,(new BrandTokens($tokens))->values);
        foreach ($c['invalidPatches'] as $patch) $this->deny(fn()=>new BrandTokens(array_replace($c['default'],$patch)));
        self::assertSame(21.0,BrandTokens::contrast('#000000','#ffffff'));
    }
    public function test_branding_scope_history_rollback_and_host_isolation(): void
    {
        [$a,$oa]=F::tenant(1);[$b,$ob]=F::tenant(2);[, $cashier]=F::cashier($a,$oa,3,'checkout-1');
        $s=app(DatabaseTenantBranding::class);$h=$a->host->value;$tokens=$this->contract()['valid'];
        $this->deny(fn()=>$s->read($h,$oa));config(['dea-branding.fixture_enabled'=>true]);
        self::assertSame(BrandTokens::DEFAULT,$s->read($h,$oa)['tokens']);
        $this->deny(fn()=>$s->update($h,$ob,0,$tokens[0]));$this->deny(fn()=>$s->update($h,$cashier,0,$tokens[0]));
        $one=$s->update($h,$oa,0,$tokens[0]);self::assertSame(1,$one['revision']);
        $this->deny(fn()=>$s->update($h,$oa,0,$tokens[1]));
        $two=$s->update($h,$oa,1,$tokens[1]);self::assertSame(2,$two['revision']);
        $three=$s->rollback($h,$oa,2,1);self::assertSame($tokens[0],$three['tokens']);
        $four=$s->rollback($h,$oa,3,0);self::assertSame(BrandTokens::DEFAULT,$four['tokens']);
        self::assertSame(0,$s->read($b->host->value,$ob)['revision']);
        self::assertSame(4,DB::table('dea_brand_versions')->count());
        DB::table('dea_brand_versions')->where('tenant_id',$a->tenantId->value)->where('revision',1)->update(['digest'=>str_repeat('0',64)]);
        $this->deny(fn()=>$s->read($h,$oa));$this->deny(fn()=>$s->update($h,$oa,4,$tokens[0]));
        self::assertSame(4,DB::table('dea_brand_versions')->count());
    }
    public function test_fixture_http_denies_selectors_and_never_caches_brand_payload(): void
    {
        [$a,$owner]=F::tenant(1);config(['dea-branding.fixture_enabled'=>true]);
        Route::match(['GET','POST'],'/_dea35-fixture/branding',TenantBrandingController::class);
        $url='https://'.$a->host->value.'/_dea35-fixture/branding';$headers=['Authorization'=>'Bearer '.$owner,'Accept'=>'application/json'];
        $this->get($url,$headers)->assertOk()->assertJsonPath('revision',0)->assertHeader('Vary','Authorization, Host');
        $this->get($url.'?tenant_id=foreign',$headers)->assertForbidden();
        $tokens=$this->contract()['valid'][0];
        $this->postJson($url,['action'=>'update','revision'=>0,'tokens'=>$tokens],$headers)->assertOk()->assertJsonPath('revision',1);
        $this->postJson($url,['action'=>'update','revision'=>1,'tokens'=>array_replace($tokens,['logo'=>'tenant-b/logo.png'])],$headers)->assertForbidden();
        config(['dea-branding.fixture_enabled'=>false]);$this->get($url,$headers)->assertForbidden();
        self::assertSame(1,DB::table('dea_brand_versions')->count());
    }
}
