<?php
declare(strict_types=1);
namespace Tests\Feature;

use App\Infrastructure\Tenancy\DatabaseTenantGameCatalog;
use App\Infrastructure\Tenancy\DatabasePlayerBoundary;
use App\Infrastructure\Tenancy\DatabaseSubscriptions;
use App\Infrastructure\Tenancy\DatabaseCommercialPlans;
use App\Infrastructure\Tenancy\DatabaseFeatureEntitlements;
use App\Infrastructure\Tenancy\DatabaseTenantCompetitions;
use App\Infrastructure\Tenancy\PublicGameAvailability;
use App\Services\Arcade\RunnerReplayVerifier;
use Domain\Shared\Clock;
use Domain\Tenancy\Branding\GameAvailability;
use Domain\Tenancy\Scope;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\Support\Dea21Fixture as F;
use Tests\Support\NativeSettlementFixture as N;
use Tests\TestCase;

final class TenantGameCatalogTest extends TestCase
{
    use RefreshDatabase;
    private function deny(callable $fn): void {try {$fn();self::fail('Unauthorized game catalog operation.');}catch (\DomainException) {}}
    private function enable(): void
    {
        N::enable();
        config(['dea-game-catalog.fixture_enabled'=>true,'dea-branding.fixture_enabled'=>true,'dea-branding.media_fixture_enabled'=>true,'dea-branding.environment_fixture_enabled'=>true,'dea-branding.character_catalog_fixture_enabled'=>true,'demian-subscriptions.fixture_enabled'=>true,'demian-subscriptions.plans_fixture_enabled'=>true,'demian-subscriptions.entitlements_fixture_enabled'=>true,'dea-native-runtime.fixture_enabled'=>true,'dea-native-turn.fixture_enabled'=>true,'demian-coupons.dea23_fixture_enabled'=>true,'demian-arcade.weekly_content_at'=>'2027-01-01T00:00:00Z']);
    }
    private function plan(string $code,int $version,array $games,bool $ranked,bool $manage=true): void
    {
        $p=Scope::platform();
        app(DatabaseCommercialPlans::class)->publish($p,$code,$version-1,'EUR',1000,'month');
        app(DatabaseFeatureEntitlements::class)->publishPolicy($p,$code,$version,['reports_read'=>true,'competition_manage'=>$manage,'staff_invite'=>false]);
        app(DatabaseTenantGameCatalog::class)->publishPolicy($p,$code,$version,$games,$ranked);
    }
    private function assign($tenant,string $code,int $version=1,int $expected=0,int $subRevision=1): void
    {
        app(DatabaseCommercialPlans::class)->assign(Scope::platform(),$tenant->tenantId,(string)Str::uuid(),$code,$version,$expected,$subRevision);
    }
    private function trial($tenant,string $code): void
    {
        app(DatabaseSubscriptions::class)->execute(Scope::platform(),$tenant->tenantId,(string)Str::uuid(),'start_trial',0);
        $this->assign($tenant,$code);
    }
    private function activate($tenant): void
    {
        app(DatabaseSubscriptions::class)->execute(Scope::platform(),$tenant->tenantId,(string)Str::uuid(),'activate',1,app(Clock::class)->now()->modify('+30 days'));
    }
    private function permits($tenant,string $game,bool $ranked): bool
    {
        return DB::transaction(fn()=>app(DatabaseTenantGameCatalog::class)->permits($tenant->tenantId,(int)DB::table('dea_tenants')->where('id',$tenant->tenantId->value)->value('revision'),$game,$ranked));
    }
    private function player($tenant,string $owner): string
    {
        $b=app(DatabasePlayerBoundary::class);$h=$tenant->host->value;
        $session=$b->exchange($h,$b->registerPlayer($h,$owner,F::PASSWORD)['enrollment']);
        $b->nativeProfile($h,$session,'Fixture player','native-fixture-v1',true);return $session;
    }
    public function test_plan_and_catalog_revisions_deny_stale_or_unentitled_games(): void
    {
        $this->enable();[$a,$oa]=F::tenant(1);[$b,$ob]=F::tenant(2);
        $s=app(DatabaseTenantGameCatalog::class);$h=$a->host->value;
        $this->plan('catalog-basic',1,['dino-run','cafe-drift'],false);$this->trial($a,'catalog-basic');$this->trial($b,'catalog-basic');
        $this->deny(fn()=>$s->update($h,$oa,0,1,0,['dino-run']));$this->activate($a);$this->activate($b);
        self::assertFalse($this->permits($a,'dino-run',false));
        $this->deny(fn()=>$s->update($h,$ob,0,1,0,['dino-run']));
        $this->deny(fn()=>$s->update($h,$oa,0,1,0,['coffee-crash']));
        $this->deny(fn()=>$s->update($h,$oa,0,1,0,['dino-run','dino-run']));
        self::assertSame(1,$s->update($h,$oa,0,1,0,['dino-run','cafe-drift'])['revision']);
        self::assertTrue($this->permits($a,'dino-run',false));self::assertFalse($this->permits($a,'dino-run',true));self::assertFalse($this->permits($b,'dino-run',false));
        $s->update($h,$oa,1,1,0,['cafe-drift']);self::assertFalse($this->permits($a,'dino-run',false));
        $s->rollback($h,$oa,2,1,0,1);self::assertTrue($this->permits($a,'dino-run',false));
        $this->plan('catalog-basic',2,['cafe-drift'],false);$this->assign($a,'catalog-basic',2,1,2);
        self::assertFalse($this->permits($a,'cafe-drift',false));
        $this->deny(fn()=>$s->rollback($h,$oa,3,2,0,1));
        $s->update($h,$oa,3,2,0,['cafe-drift']);self::assertTrue($this->permits($a,'cafe-drift',false));
        DB::table('dea_plan_game_policies')->where('code','catalog-basic')->where('version',2)->update(['ranked_dino'=>true]);
        self::assertFalse($this->permits($a,'cafe-drift',false));
        self::assertSame(4,DB::table('dea_game_catalog_versions')->count());
    }
    public function test_native_catalog_and_starts_are_narrowed_without_granting_ranked(): void
    {
        $this->enable();[$a,$oa]=F::tenant(1);[$b,$ob]=F::tenant(2);$h=$a->host->value;$p=Scope::platform();
        $this->plan('catalog-ranked',1,['dino-run','cafe-drift'],true);$this->trial($a,'catalog-ranked');$this->activate($a);
        $this->trial($b,'catalog-ranked');$this->activate($b);
        $s=app(DatabaseTenantGameCatalog::class);$bnd=app(DatabasePlayerBoundary::class);$ta=$this->player($a,$oa);$tb=$this->player($b,$ob);
        self::assertSame([],$bnd->nativeTurnCatalog($h,$ta)['contracts']);
        $s->update($h,$oa,0,1,0,['dino-run','cafe-drift']);
        self::assertSame(['cafe-drift'],array_column($bnd->nativeTurnCatalog($h,$ta)['contracts'],'game_id'));
        $this->deny(fn()=>$bnd->nativeTurnStart($h,$ta,'coffee-crash',false,(string)Str::uuid()));
        $this->deny(fn()=>$bnd->nativeTurnStart($b->host->value,$tb,'cafe-drift',false,(string)Str::uuid()));
        $run=$bnd->nativeTurnStart($h,$ta,'cafe-drift',false,(string)Str::uuid());self::assertFalse($run['reward_eligible']);
        $now=app(Clock::class)->now();$version=app(RunnerReplayVerifier::class)->versionAt($now);
        $calendar=(string)Str::uuid();$comp=app(DatabaseTenantCompetitions::class);
        $this->deny(fn()=>$comp->create($h,$oa,$calendar,'dino-run','forged-rules',$now,$now->modify('+1 day'),'IRR',1000,1000));
        $comp->create($h,$oa,$calendar,'dino-run',$version,$now,$now->modify('+1 day'),'IRR',1000,1000);
        self::assertSame(['dino-run'],$bnd->nativeCatalog($h,$ta)['games']);
        $s->update($h,$oa,1,1,0,['cafe-drift']);
        self::assertSame([],$bnd->nativeCatalog($h,$ta)['games']);
        $this->deny(fn()=>$bnd->nativeStart($h,$ta,$calendar,(string)Str::uuid(),'darya',420));
        self::assertSame(0,DB::table('dea_native_runs')->count());
        $s->update($h,$oa,2,1,0,['dino-run']);
        $start=$bnd->nativeStart($h,$ta,$calendar,(string)Str::uuid(),'darya',420);
        self::assertSame($version,$start['rules_version']);
        app(DatabaseSubscriptions::class)->execute($p,$a->tenantId,(string)Str::uuid(),'cancel',2);
        self::assertSame([],$bnd->nativeCatalog($h,$ta)['games']);
        $this->deny(fn()=>$bnd->nativeStart($h,$ta,$calendar,(string)Str::uuid(),'darya',420));
        self::assertSame(1,DB::table('dea_native_runs')->count());self::assertSame(0,DB::table('arcade_coupons')->count());
    }
    public function test_closed_domain_and_default_profile(): void
    {
        self::assertSame('',PublicGameAvailability::encoded());
        self::assertSame(['dino-run'],(new GameAvailability(['dino-run']))->games);
        foreach ([['boss-arena'],['../dino-run'],['dino-run','dino-run'],[['id'=>'dino-run']]] as $v) $this->deny(fn()=>new GameAvailability($v));
    }
}
