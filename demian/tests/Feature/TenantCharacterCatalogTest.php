<?php
declare(strict_types=1);
namespace Tests\Feature;

use App\Infrastructure\Tenancy\CharacterPackInspector;
use App\Infrastructure\Tenancy\DatabaseTenantCharacterCatalog;
use App\Infrastructure\Tenancy\DatabaseTenantEnvironment;
use App\Infrastructure\Tenancy\PublicCharacterShowcase;
use Domain\Tenancy\Branding\CharacterCatalog;
use Domain\Tenancy\Branding\EnvironmentProfile;
use Domain\Tenancy\Scope;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\Support\Dea21Fixture as F;
use Tests\TestCase;

final class TenantCharacterCatalogTest extends TestCase
{
    use RefreshDatabase;
    private function deny(callable $fn): void {try {$fn();self::fail('Invalid catalog accepted.');}catch (\DomainException) {}}
    private function enable(): void {config(['dea-branding.fixture_enabled'=>true,'dea-branding.media_fixture_enabled'=>true,'dea-branding.environment_fixture_enabled'=>true,'dea-branding.character_catalog_fixture_enabled'=>true]);}
    public function test_canonical_pack_receipts_and_closed_catalog(): void
    {
        $p=app(CharacterPackInspector::class);$slugs=array_keys($p->installed());
        self::assertContains('helia',$slugs);self::assertContains('darya',$slugs);self::assertNotContains('ronak',$slugs);
        $a=$p->inspect('darya');self::assertSame('darya',$a['slug']);self::assertSame(15,$a['pack_version']);self::assertSame('lite-showcase-only',$a['scope']);
        self::assertLessThanOrEqual(8388608,$a['decoded_bytes']);self::assertSame($a,$p->inspect('darya'));
        foreach (['digest','manifest_sha','identity_sha','atlas_sha','sprite_sha','preview_sha'] as $k) self::assertMatchesRegularExpression('/^[0-9a-f]{64}$/',$a[$k]);
        $this->deny(fn()=>$p->inspect('../../darya'));$this->deny(fn()=>$p->inspect('ronak'));
        foreach ([['ronak'],['Darya'],['darya','darya'],[['slug'=>'darya']],array_slice($slugs,0,9)] as $v) $this->deny(fn()=>new CharacterCatalog($v,$slugs));
        self::assertSame(['helia','darya'],(new CharacterCatalog(['helia','darya'],$slugs))->slugs);
        self::assertSame('',PublicCharacterShowcase::encoded());
    }
    public function test_tenant_reviews_catalog_revisions_revocation_and_rollback(): void
    {
        [$a,$oa]=F::tenant(1);[$b,$ob]=F::tenant(2);[, $cashier]=F::cashier($a,$oa,3,'checkout-1');
        $h=$a->host->value;$s=app(DatabaseTenantCharacterCatalog::class);$p=Scope::platform();
        $receipt=app(CharacterPackInspector::class)->inspect('darya');$d=$receipt['digest'];$rights=str_repeat('a',64);$art=str_repeat('b',64);
        $this->deny(fn()=>$s->preview($h,$oa));$this->enable();
        self::assertTrue($s->preview($h,$oa)['fallback']);
        $this->deny(fn()=>$s->update($h,$oa,0,0,0,['darya']));
        $this->deny(fn()=>$s->review(Scope::tenant($a->tenantId),$a->tenantId,'darya',0,$d,$rights,$art,true));
        $this->deny(fn()=>$s->review($p,$a->tenantId,'darya',0,str_repeat('d',64),$rights,$art,true));
        self::assertSame('approved',$s->review($p,$a->tenantId,'darya',0,$d,$rights,$art,true)['state']);
        $this->deny(fn()=>$s->update($b->host->value,$ob,0,0,0,['darya']));
        $this->deny(fn()=>$s->update($h,$ob,0,0,0,['darya']));$this->deny(fn()=>$s->update($h,$cashier,0,0,0,['darya']));
        self::assertSame(1,$s->update($h,$oa,0,0,0,['darya'])['revision']);
        self::assertSame(['darya'],$s->preview($h,$oa)['slugs']);self::assertFalse($s->preview($h,$oa)['production_authorized']);
        $this->deny(fn()=>$s->update($h,$oa,0,0,0,[]));
        $s->update($h,$oa,1,0,0,[]);self::assertTrue($s->preview($h,$oa)['fallback']);
        $s->rollback($h,$oa,2,0,0,1);self::assertSame(['darya'],$s->preview($h,$oa)['slugs']);
        $s->review($p,$a->tenantId,'darya',1,$d,$rights,str_repeat('c',64),false);
        self::assertTrue($s->preview($h,$oa)['fallback']);$this->deny(fn()=>$s->rollback($h,$oa,3,0,0,1));
        $this->deny(fn()=>$s->review($p,$a->tenantId,'darya',2,$d,$rights,$art,true));
        $s->rollback($h,$oa,3,0,0,0);self::assertSame(4,$s->preview($h,$oa)['revision']);
        self::assertSame(0,$s->preview($b->host->value,$ob)['revision']);
        self::assertSame(2,DB::table('dea_character_pack_reviews')->count());self::assertSame(4,DB::table('dea_character_catalog_versions')->count());
        DB::table('dea_character_catalog_versions')->where('tenant_id',$a->tenantId->value)->where('revision',1)->update(['digest'=>str_repeat('0',64)]);
        $this->deny(fn()=>$s->preview($h,$oa));
    }
    public function test_environment_revision_fences_catalog(): void
    {
        [$a,$owner]=F::tenant(1);$this->enable();$h=$a->host->value;$s=app(DatabaseTenantCharacterCatalog::class);
        $d=app(CharacterPackInspector::class)->inspect('darya')['digest'];
        $s->review(Scope::platform(),$a->tenantId,'darya',0,$d,str_repeat('a',64),str_repeat('b',64),true);
        $s->update($h,$owner,0,0,0,['darya']);
        app(DatabaseTenantEnvironment::class)->update($h,$owner,0,0,EnvironmentProfile::DEFAULT,null);
        self::assertTrue($s->preview($h,$owner)['fallback']);
        $this->deny(fn()=>$s->update($h,$owner,1,0,0,['darya']));
        self::assertSame(2,$s->update($h,$owner,1,0,1,['darya'])['revision']);
        self::assertSame(['darya'],$s->preview($h,$owner)['slugs']);
    }
}
