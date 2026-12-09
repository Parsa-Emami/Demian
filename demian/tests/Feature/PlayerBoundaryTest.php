<?php
declare(strict_types=1);
namespace Tests\Feature;

use App\Infrastructure\Tenancy\DatabaseIdentityProvisioner;
use App\Infrastructure\Tenancy\DatabasePlayerBoundary;
use App\Infrastructure\Tenancy\DatabaseTenantProvisioning;
use App\Infrastructure\Tenancy\TenantRows;
use Domain\Shared\Clock;
use Domain\Tenancy\Player\PlayerIdentityId;
use Domain\Tenancy\Player\PlayerMembershipId;
use Domain\Tenancy\Scope;
use Domain\Tenancy\TenantState;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\Support\Dea21Fixture as F;
use Tests\TestCase;

final class PlayerBoundaryTest extends TestCase
{
    use RefreshDatabase;
    private function player($p,int $n): string
    {
        $identity=new PlayerIdentityId(F::id(7,$n));$member=new PlayerMembershipId(F::id(8,1));
        $service=app(DatabaseIdentityProvisioner::class);$scope=Scope::platform();
        $service->createPlayer($scope,$identity);
        $tenant=TenantRows::tenant(DB::table('dea_tenants')->where('id',$p->tenantId->value)->first());
        $service->linkPlayer($scope,$tenant,$member,$identity);
        return $member->value;
    }
    private function url($p,string $op): string {return 'https://'.$p->host->value.'/_dea-closure02/player/'.$op;}
    private function headers(string $token): array {return ['Authorization'=>'Bearer '.$token,'Accept'=>'application/json'];}
    private function enable(): void
    {
        config(['dea-player-boundary.fixture_enabled'=>true,'dea-legacy-boundary.enabled'=>true,'dea-legacy-boundary.hosts'=>['legacy.example.test']]);
    }
    public function test_enrollment_session_and_qr_are_bound_to_exact_host_membership_and_revision(): void
    {
        [$a]=F::tenant(1);[$b]=F::tenant(2);$ma=$this->player($a,1);$mb=$this->player($b,2);
        self::assertSame($ma,$mb); // deliberately colliding scoped IDs
        $this->enable();$s=app(DatabasePlayerBoundary::class);$platform=Scope::platform();
        $ea=$s->enroll($platform,$a->tenantId,$a->host->value,$ma);
        $eb=$s->enroll($platform,$b->tenantId,$b->host->value,$mb);
        $this->post($this->url($b,'exchange'),[],$this->headers($ea))->assertForbidden();
        $ta=$this->post($this->url($a,'exchange'),[],$this->headers($ea))->assertOk()->assertHeaderMissing('Set-Cookie')->json('token');
        $tb=$this->post($this->url($b,'exchange'),[],$this->headers($eb))->assertOk()->json('token');
        $this->post($this->url($a,'exchange'),[],$this->headers($ea))->assertForbidden();
        self::assertSame(0,DB::table('dea_player_sessions')->where('token_digest',$ta)->count());
        self::assertSame(1,DB::table('dea_player_sessions')->where('token_digest',hash('sha256',$ta))->count());
        $qr=$s->issueQr($platform,$a->tenantId,$a->host->value,$ta,$a->branchId->value);
        $this->postJson($this->url($b,'check-in'),['qr'=>$qr],$this->headers($tb))->assertForbidden();
        $this->postJson($this->url($a,'check-in'),['qr'=>$qr],$this->headers($tb))->assertForbidden();
        $this->postJson($this->url($a,'check-in'),['qr'=>$qr,'tenant_id'=>$b->tenantId->value],$this->headers($ta))->assertForbidden();
        $this->postJson($this->url($a,'check-in'),['qr'=>$qr],$this->headers($ta))->assertOk()->assertExactJson(['branch_id'=>$a->branchId->value,'checked_in'=>true]);
        $this->postJson($this->url($a,'check-in'),['qr'=>$qr],$this->headers($ta))->assertForbidden();
        $qr2=$s->issueQr($platform,$a->tenantId,$a->host->value,$ta,$a->branchId->value);
        DB::table('dea_branches')->where('tenant_id',$a->tenantId->value)->where('id',$a->branchId->value)->increment('revision');
        $this->postJson($this->url($a,'check-in'),['qr'=>$qr2],$this->headers($ta))->assertForbidden();
        $this->post($this->url($a,'revoke'),[],$this->headers($ta))->assertOk();
        $this->post($this->url($a,'revoke'),[],$this->headers($ta))->assertForbidden();
        $this->get('https://'.$a->host->value.'/api/v1/arcade/competition/leaderboard')->assertNotFound();
        self::assertSame(0,DB::table('arcade_coupons')->count());
    }
    public function test_reward_projection_and_calendar_never_fall_back_to_shared_legacy_data(): void
    {
        [$a]=F::tenant(1);[$b]=F::tenant(2);$ma=$this->player($a,1);$mb=$this->player($b,2);
        [$ca]=F::coupon($a,1);[$cb]=F::coupon($b,2);[$unmapped]=F::coupon($a,3,false);
        foreach ([[$a,$ma,$ca],[$b,$mb,$cb]] as [$p,$m,$coupon]) {
            DB::table('dea_competition_player_links')->insert(['tenant_id'=>$p->tenantId->value,'membership_id'=>$m,'legacy_player_id'=>DB::table('arcade_coupons')->where('id',$coupon)->value('player_id'),'evidence_digest'=>str_repeat('a',64)]);
        }
        $this->enable();$s=app(DatabasePlayerBoundary::class);$p=Scope::platform();
        $ta=$s->exchange($a->host->value,$s->enroll($p,$a->tenantId,$a->host->value,$ma));
        $tb=$s->exchange($b->host->value,$s->enroll($p,$b->tenantId,$b->host->value,$mb));
        $body=$this->get($this->url($a,'rewards'),$this->headers($ta))->assertOk()->json('rewards');
        self::assertSame([$ca],array_column($body,'id'));
        self::assertArrayNotHasKey('code_hash',$body[0]);self::assertArrayNotHasKey('code_ciphertext',$body[0]);
        self::assertSame([$cb],array_column($this->get($this->url($b,'rewards'),$this->headers($tb))->assertOk()->json('rewards'),'id'));
        $this->get($this->url($b,'rewards'),$this->headers($ta))->assertForbidden();
        $this->get($this->url($a,'rewards').'?tenant_id='.$b->tenantId->value,$this->headers($ta))->assertForbidden();
        $this->get($this->url($a,'rewards'),$this->headers($ta)+['X-Forwarded-Host'=>$b->host->value])->assertForbidden();
        $id=F::id(9,1);$now=app(Clock::class)->now();
        DB::table('dea_competitions')->insert(['tenant_id'=>$a->tenantId->value,'id'=>$id,'game_id'=>'dino-run','rules_version'=>'fixture','starts_at'=>TenantRows::stamp($now),'ends_at'=>TenantRows::stamp($now->modify('+1 day')),'currency'=>'IRR','budget_minor'=>1000,'reward_minor'=>100,'reserved_minor'=>0,'tenant_revision'=>2,'state'=>'open']);
        $this->postJson($this->url($a,'leaderboard'),['competition'=>$id],$this->headers($ta))->assertOk()->assertExactJson(['top'=>[],'mine'=>null]);
        $this->postJson($this->url($b,'leaderboard'),['competition'=>$id],$this->headers($tb))->assertForbidden();
        app(DatabaseTenantProvisioning::class)->changeState($p,$a,TenantState::Suspended,2);
        $this->get($this->url($a,'rewards'),$this->headers($ta))->assertForbidden();
        config(['dea-player-boundary.fixture_enabled'=>false]);
        $this->get($this->url($b,'rewards'),$this->headers($tb))->assertForbidden();
        self::assertSame(3,DB::table('arcade_coupons')->count());
    }

    public function test_rankings_are_anonymous_and_filtered_to_tenant_and_active_membership(): void
    {
        [$a,$oa]=F::tenant(1);[$b,$ob]=F::tenant(2);
        [$ma,$la]=\Tests\Support\Dea23Fixture::player($a,1);
        [$mb,$lb]=\Tests\Support\Dea23Fixture::player($b,2);
        [$ma2,$la2]=\Tests\Support\Dea23Fixture::player($a,3);
        $ca=\Tests\Support\Dea23Fixture::calendar($a,$oa);
        $cb=\Tests\Support\Dea23Fixture::calendar($b,$ob);
        $competitions=app(\App\Infrastructure\Tenancy\DatabaseTenantCompetitions::class);
        foreach ([[$a,$oa,$ca,$la,100],[$a,$oa,$ca,$la,200],[$a,$oa,$ca,$la2,300],[$b,$ob,$cb,$lb,999]] as [$p,$owner,$calendar,$legacy,$score]) {
            $competitions->importVerifiedRun($p->host->value,$owner,$calendar,\Tests\Support\Dea23Fixture::run($legacy,$score));
        }
        $this->enable();$s=app(DatabasePlayerBoundary::class);$p=Scope::platform();
        $ta=$s->exchange($a->host->value,$s->enroll($p,$a->tenantId,$a->host->value,$ma));
        $tb=$s->exchange($b->host->value,$s->enroll($p,$b->tenantId,$b->host->value,$mb));
        self::assertSame(['top'=>[['rank'=>1,'score'=>300],['rank'=>2,'score'=>200]],'mine'=>['rank'=>2,'score'=>200]],$s->leaderboard($a->host->value,$ta,$ca));
        self::assertSame(['top'=>[['rank'=>1,'score'=>999]],'mine'=>['rank'=>1,'score'=>999]],$s->leaderboard($b->host->value,$tb,$cb));
        DB::table('dea_player_memberships')->where('tenant_id',$a->tenantId->value)->where('id',$ma2)->update(['state'=>'revoked']);
        self::assertSame(['top'=>[['rank'=>1,'score'=>200]],'mine'=>['rank'=>1,'score'=>200]],$s->leaderboard($a->host->value,$ta,$ca));
    }

    public function test_expiry_rotation_and_identity_revision_invalidate_credentials(): void
    {
        $clock=new class implements Clock {
            public \DateTimeImmutable $at;
            public function __construct(){ $this->at=new \DateTimeImmutable('2026-12-07T12:00:00Z'); }
            public function now(): \DateTimeImmutable{return $this->at;}
        };
        $this->app->instance(Clock::class,$clock);
        [$a]=F::tenant(1);$m=$this->player($a,1);$this->enable();
        $s=app(DatabasePlayerBoundary::class);$p=Scope::platform();$h=$a->host->value;
        $expired=$s->enroll($p,$a->tenantId,$h,$m);
        $clock->at=$clock->at->modify('+5 minutes');
        $this->post($this->url($a,'exchange'),[],$this->headers($expired))->assertForbidden();
        $t=$s->exchange($h,$s->enroll($p,$a->tenantId,$h,$m));
        $q=$s->issueQr($p,$a->tenantId,$h,$t,$a->branchId->value);
        $clock->at=$clock->at->modify('+2 minutes');
        $this->postJson($this->url($a,'check-in'),['qr'=>$q],$this->headers($t))->assertForbidden();
        $new=$s->exchange($h,$s->enroll($p,$a->tenantId,$h,$m));
        $this->post($this->url($a,'revoke'),[],$this->headers($t))->assertForbidden();
        DB::table('dea_identities')->where('id',F::id(7,1))->increment('revision');
        $this->post($this->url($a,'revoke'),[],$this->headers($new))->assertForbidden();
        $fresh=$s->exchange($h,$s->enroll($p,$a->tenantId,$h,$m));
        $clock->at=$clock->at->modify('+30 minutes');
        $this->post($this->url($a,'revoke'),[],$this->headers($fresh))->assertForbidden();
    }

    public function test_owner_registration_and_recovery_require_current_scope_and_password(): void
    {
        [$a,$oa]=F::tenant(1);[$b,$ob]=F::tenant(2);[, $cashier]=F::cashier($a,$oa,3,'checkout-1');
        $this->enable();$s=app(DatabasePlayerBoundary::class);$h=$a->host->value;
        $deny=function(callable $fn): void {
            try {$fn();self::fail('Unauthorized player operation.');} catch (\App\Application\Tenancy\ContextDenied $e) {self::assertSame('Tenant context unavailable.',$e->getMessage());}
        };
        $deny(fn()=>$s->registerPlayer($h,$oa,'incorrect-password'));
        $deny(fn()=>$s->registerPlayer($h,$ob,F::PASSWORD));
        $deny(fn()=>$s->registerPlayer($h,$cashier,F::PASSWORD));
        $aPlayer=$s->registerPlayer($h,$oa,F::PASSWORD);
        $bPlayer=$s->registerPlayer($b->host->value,$ob,F::PASSWORD);
        $token=$s->exchange($h,$aPlayer['enrollment']);
        $deny(fn()=>$s->recoverPlayer($h,$oa,F::PASSWORD,$bPlayer['membership_id']));
        $deny(fn()=>$s->recoverPlayer($h,$cashier,F::PASSWORD,$aPlayer['membership_id']));
        $new=$s->recoverPlayer($h,$oa,F::PASSWORD,$aPlayer['membership_id']);
        $deny(fn()=>$s->revoke($h,$token));
        $next=$s->exchange($h,$new);
        $s->revoke($h,$next);
        self::assertSame(2,DB::table('dea_player_memberships')->count());
        self::assertSame(2,DB::table('dea_authorization_audit')->where('tenant_id',$a->tenantId->value)->whereIn('permission',['player.fixture.register','player.fixture.recover'])->count());
        self::assertSame(0,DB::table('arcade_players')->count());
    }

    public function test_verified_run_claim_is_scoped_and_idempotent_without_client_scores(): void
    {
        [$a,$oa]=F::tenant(1);[$b,$ob]=F::tenant(2);
        [$ma,$la]=\Tests\Support\Dea23Fixture::player($a,1);[$mb,$lb]=\Tests\Support\Dea23Fixture::player($b,2);
        $ca=\Tests\Support\Dea23Fixture::calendar($a,$oa);$cb=\Tests\Support\Dea23Fixture::calendar($b,$ob);
        $ra=\Tests\Support\Dea23Fixture::run($la,123);$rb=\Tests\Support\Dea23Fixture::run($lb,999);
        $bad=\Tests\Support\Dea23Fixture::run($la,456,'fixture-v1','started');
        $this->enable();$s=app(DatabasePlayerBoundary::class);$p=Scope::platform();
        $ta=$s->exchange($a->host->value,$s->enroll($p,$a->tenantId,$a->host->value,$ma));
        $tb=$s->exchange($b->host->value,$s->enroll($p,$b->tenantId,$b->host->value,$mb));
        $url=$this->url($a,'submit-run');$headers=$this->headers($ta);
        foreach ([['competition'=>$ca,'run'=>$rb],['competition'=>$cb,'run'=>$ra],['competition'=>$ca,'run'=>$bad],['competition'=>$ca,'run'=>$ra,'score'=>1000000]] as $body) $this->postJson($url,$body,$headers)->assertForbidden();
        $this->postJson($url,['competition'=>$ca,'run'=>$ra],$this->headers($tb))->assertForbidden();
        $this->postJson($url,['competition'=>$ca,'run'=>$ra],$headers)->assertOk()->assertExactJson(['run_id'=>$ra,'score'=>123,'replay'=>false]);
        $this->postJson($url,['competition'=>$ca,'run'=>$ra],$headers)->assertOk()->assertExactJson(['run_id'=>$ra,'score'=>123,'replay'=>true]);
        self::assertSame(1,DB::table('dea_competition_scores')->count());
        DB::table('arcade_runs')->where('id',$ra)->update(['score'=>124]);
        $this->postJson($url,['competition'=>$ca,'run'=>$ra],$headers)->assertForbidden();
        self::assertSame(123,(int)DB::table('dea_competition_scores')->where('run_id',$ra)->value('score'));
        $this->postJson($this->url($a,'leaderboard'),['competition'=>$ca],$headers)->assertForbidden();
        self::assertSame(0,DB::table('dea_competition_reservations')->count());
        self::assertSame(0,DB::table('arcade_coupons')->count());
    }

    public function test_corrupt_session_timestamp_returns_generic_denial_without_secret(): void
    {
        [$a]=F::tenant(1);$m=$this->player($a,1);$this->enable();
        $s=app(DatabasePlayerBoundary::class);$h=$a->host->value;
        $token=$s->exchange($h,$s->enroll(Scope::platform(),$a->tenantId,$h,$m));
        DB::table('dea_player_sessions')->where('token_digest',hash('sha256',$token))->update(['expires_at'=>'invalid-stored-timestamp']);
        $response=$this->post($this->url($a,'revoke'),[],$this->headers($token));
        $response->assertForbidden()->assertExactJson(['message'=>'Player resource unavailable.'])->assertHeader('X-Content-Type-Options','nosniff');
        self::assertStringNotContainsString($token,$response->getContent());
        self::assertNull(DB::table('dea_player_sessions')->where('token_digest',hash('sha256',$token))->value('closed_at'));
    }
}
