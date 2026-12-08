<?php
declare(strict_types=1);
namespace Tests\Feature;

use App\Infrastructure\Tenancy\DatabasePlayerBoundary;
use Domain\Tenancy\Scope;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\Support\Dea21Fixture as F;
use Tests\Support\NativeSettlementFixture as N;
use Tests\TestCase;

final class NativeRuntimeGatewayTest extends TestCase
{
    use RefreshDatabase;
    private function endpoint($p,string $audience,string $operation): string
    {
        return 'https://'.$p->host->value.'/api/v1/native/'.$audience.'/'.$operation;
    }
    private function auth(string $token): array {return ['Authorization'=>'Bearer '.$token,'Accept'=>'application/json'];}
    private function enableRuntime(): N
    {
        $clock=N::enable();config(['dea-native-runtime.fixture_enabled'=>true]);return $clock;
    }
    public function test_gateway_registration_and_profile_never_accept_foreign_host_or_selector(): void
    {
        $clock=$this->enableRuntime();[$a,$oa]=F::tenant(1);[$b,$ob]=F::tenant(2);
        $this->postJson($this->endpoint($b,'staff','register'),['password'=>F::PASSWORD],$this->auth($oa))->assertForbidden();
        $this->postJson($this->endpoint($a,'staff','register'),['password'=>F::PASSWORD,'tenant_id'=>$b->tenantId->value],$this->auth($oa))->assertForbidden();
        $registration=$this->postJson($this->endpoint($a,'staff','register'),['password'=>F::PASSWORD],$this->auth($oa))->assertOk()->assertHeader('Cache-Control','max-age=0, no-store, private')->json();
        $enrollment=$registration['enrollment'];
        $this->post($this->endpoint($b,'player','exchange'),[],$this->auth($enrollment))->assertForbidden();
        $token=$this->post($this->endpoint($a,'player','exchange'),[],$this->auth($enrollment))->assertOk()->assertHeaderMissing('Set-Cookie')->json('token');
        $this->post($this->endpoint($a,'player','exchange'),[],$this->auth($enrollment))->assertForbidden();
        $profile=['display_name'=>'Native player','policy'=>'native-fixture-v1','accepted'=>true];
        $this->postJson($this->endpoint($a,'player','profile'),$profile,$this->auth($token)+['Origin'=>'https://'.$b->host->value])->assertForbidden();
        $this->postJson($this->endpoint($a,'player','profile'),$profile,$this->auth($token)+['X-Forwarded-Host'=>$b->host->value])->assertForbidden();
        $this->postJson($this->endpoint($a,'player','profile'),$profile,$this->auth($token)+['Cookie'=>'legacy=fixture'])->assertForbidden();
        $this->postJson($this->endpoint($a,'player','profile'),$profile,$this->auth($token))->assertOk();
        $this->post($this->endpoint($a,'player','catalog'),[],$this->auth($token))->assertOk()->assertExactJson(['games'=>['dino-run'],'competitions'=>[],'production_authorized'=>false]);
        $this->postJson($this->endpoint($a,'staff','register'),['password'=>F::PASSWORD],$this->auth($token))->assertForbidden();
        $this->post($this->endpoint($a,'player','revoke'),[],$this->auth($token))->assertOk();
        $this->post($this->endpoint($a,'player','catalog'),[],$this->auth($token))->assertForbidden();
        self::assertSame(1,DB::table('dea_native_players')->count());
        self::assertSame(0,DB::table('arcade_players')->count());
        $this->get('https://'.$a->host->value.'/_dea-native')->assertOk()->assertSee('Native Lab')->assertHeader('X-Frame-Options','DENY');
        $this->get('https://'.$a->host->value.'/_dea-native/client.mjs')->assertOk()->assertSee('NativeRuntimeClient');
        $this->get('https://legacy.example.test/_dea-native')->assertNotFound();
        $this->get('https://unknown.example.test/_dea-native')->assertNotFound();
        config(['dea-native-runtime.fixture_enabled'=>false]);
        $this->get('https://'.$a->host->value.'/_dea-native')->assertNotFound();
        $this->postJson($this->endpoint($a,'staff','register'),['password'=>F::PASSWORD],$this->auth($oa))->assertForbidden();
    }
    public function test_public_fixture_manifest_is_host_bound_and_never_cached(): void
    {
        $this->enableRuntime();[$a,$oa]=F::tenant(1);[$b,$ob]=F::tenant(2);
        config(['dea-branding.fixture_enabled'=>true]);
        $branding=app(\App\Infrastructure\Tenancy\DatabaseTenantBranding::class);
        $tokens=\Domain\Tenancy\Branding\BrandTokens::DEFAULT;
        $branding->update($a->host->value,$oa,0,array_replace($tokens,['name'=>'Cafe Alpha']));
        $branding->update($b->host->value,$ob,0,array_replace($tokens,['name'=>'Cafe Beta']));
        $path='/_dea-native/manifest.webmanifest';$url='https://'.$a->host->value.$path;
        $shell=$this->get('https://'.$a->host->value.'/_dea-native')->assertOk()->assertSee('manifest.webmanifest');
        self::assertStringContainsString("manifest-src 'self'",$shell->headers->get('Content-Security-Policy'));
        $this->get($url)->assertOk()->assertHeader('Cache-Control','max-age=0, no-store, private')->assertHeader('Content-Type','application/manifest+json; charset=utf-8')->assertJsonPath('name','Cafe Alpha · Native Lab')->assertJsonPath('id','/_dea-native')->assertDontSee($a->tenantId->value);
        $this->get('https://'.$b->host->value.$path)->assertOk()->assertJsonPath('name','Cafe Beta · Native Lab');
        $this->get($url.'?tenant_id=foreign')->assertNotFound();
        $this->get($url,['X-Forwarded-Host'=>$b->host->value])->assertNotFound();
        $this->get('https://unknown.example.test'.$path)->assertNotFound();
        $this->get('https://'.$a->host->value.'/_dea-native/icon-192.png')->assertOk()->assertHeader('Content-Type','image/png');
        DB::table('dea_brand_versions')->where('tenant_id',$a->tenantId->value)->update(['digest'=>str_repeat('0',64)]);
        $this->get($url)->assertNotFound();
        DB::table('dea_verified_hosts')->where('host',$b->host->value)->update(['revoked_at'=>'2026-12-08T10:00:00.000000Z']);
        $this->get('https://'.$b->host->value.$path)->assertNotFound();
        config(['dea-native-runtime.fixture_enabled'=>false]);$this->get($url)->assertNotFound();
    }
    public function test_localized_native_shell_and_manifest_follow_only_verified_host(): void
    {
        $this->enableRuntime();[$a,$oa]=F::tenant(1);[$b,$ob]=F::tenant(2);
        config(['dea-localization.fixture_enabled'=>true]);
        $settings=app(\App\Infrastructure\Tenancy\DatabaseTenantConfiguration::class);
        $settings->updatePresentation($a->host->value,$oa,'en','Europe/London',1);
        $one='https://'.$a->host->value.'/_dea-native';$two='https://'.$b->host->value.'/_dea-native';
        $this->get($one)->assertOk()->assertSee('lang="en" dir="ltr"',false)->assertSee('Europe/London')->assertSee('Tenant laboratory');
        $this->get($two)->assertOk()->assertSee('lang="fa" dir="rtl"',false)->assertDontSee('Europe/London');
        $this->get($one.'/manifest.webmanifest')->assertOk()->assertJsonPath('lang','en')->assertJsonPath('dir','ltr');
        $this->get($two.'/manifest.webmanifest')->assertOk()->assertJsonPath('lang','fa')->assertJsonPath('dir','rtl');
        $this->get($one.'?locale=fa')->assertNotFound();
        DB::table('dea_organization_config_versions')->where('tenant_id',$a->tenantId->value)->where('revision',2)->update(['digest'=>str_repeat('0',64)]);
        $this->get($one)->assertNotFound();
        $this->get($two)->assertOk();
    }
    public function test_native_rank_and_redemption_via_gateway_preserve_tenant_and_receipt_scope(): void
    {
        $clock=$this->enableRuntime();[$a,$oa]=F::tenant(1);[$b,$ob]=F::tenant(2);
        [, $cashier]=F::cashier($a,$oa,3,'checkout-1');
        $d=$clock->seed($a,$oa);$id=$d['calendar'];$clock->at=$d['end'];
        $seal=['competition'=>$id,'branch_ref'=>$a->branchId->value];
        $this->postJson($this->endpoint($b,'staff','finalize'),$seal,$this->auth($ob))->assertForbidden();
        $this->postJson($this->endpoint($a,'staff','finalize'),$seal,$this->auth($oa))->assertOk()->assertJsonPath('winner_count',1);
        $players=app(DatabasePlayerBoundary::class);
        $token=$players->exchange($a->host->value,$players->enroll(Scope::platform(),$a->tenantId,$a->host->value,$d['member']));
        $this->postJson($this->endpoint($a,'player','ranking'),['competition'=>$id],$this->auth($token))->assertOk()->assertExactJson(['state'=>'sealed','top'=>[['rank'=>1,'score'=>$d['score']]],'mine'=>['rank'=>1,'score'=>$d['score']]]);
        $coupon=$this->post($this->endpoint($a,'player','coupons'),[],$this->auth($token))->assertOk()->json('coupons.0.id');
        $body=['coupon'=>$coupon,'request'=>(string)Str::uuid(),'subtotal'=>2000,'currency'=>'IRR'];
        $this->postJson($this->endpoint($a,'staff','redeem'),$body,$this->auth($oa))->assertForbidden();
        $receipt=$this->postJson($this->endpoint($a,'staff','redeem'),$body,$this->auth($cashier))->assertOk()->assertJsonPath('discount_minor',1000)->json();
        self::assertArrayNotHasKey('tenant_id',$receipt);self::assertArrayNotHasKey('cashier_membership_id',$receipt);
        $this->postJson($this->endpoint($a,'staff','redeem'),$body,$this->auth($cashier))->assertOk()->assertJsonPath('replay',true)->assertJsonPath('id',$receipt['id']);
        $this->postJson($this->endpoint($a,'staff','reconcile'),['competition'=>$id],$this->auth($oa))->assertOk()->assertJsonPath('redeemed_minor',1000);
        self::assertSame(1,DB::table('dea_native_receipts')->count());
        self::assertSame(0,DB::table('arcade_coupon_redemptions')->count());
    }

    private function postNative($p,string $operation,string $token,array $body): \Illuminate\Testing\TestResponse
    {
        return $this->postJson($this->endpoint($p,'player',$operation),$body,$this->auth($token));
    }
    public function test_gateway_native_run_requires_profile_and_verified_terminal_replay(): void
    {
        $clock=$this->enableRuntime();
        [$a,$oa]=F::tenant(1);[$b,$ob]=F::tenant(2);
        $players=app(DatabasePlayerBoundary::class);
        $ta=$players->exchange($a->host->value,$players->registerPlayer($a->host->value,$oa,F::PASSWORD)['enrollment']);
        $tb=$players->exchange($b->host->value,$players->registerPlayer($b->host->value,$ob,F::PASSWORD)['enrollment']);
        $verifier=app(\App\Services\Arcade\RunnerReplayVerifier::class);$version=$verifier->versionAt($clock->now());
        $calendar=(string)Str::uuid();
        foreach ([[$a,$oa],[$b,$ob]] as [$p,$owner]) app(\App\Infrastructure\Tenancy\DatabaseTenantCompetitions::class)->create($p->host->value,$owner,$calendar,'dino-run',$version,$clock->at->modify('-1 hour'),$clock->at->modify('+1 day'),'IRR',1000,1000);
        $request=['competition'=>$calendar,'request'=>(string)Str::uuid(),'character'=>'darya','width'=>420];
        $this->postNative($a,'start',$ta,$request)->assertForbidden();
        $profile=['display_name'=>'Native player','policy'=>'native-fixture-v1','accepted'=>true];
        $this->postNative($a,'profile',$ta,$profile)->assertOk();
        $this->postNative($b,'profile',$tb,$profile)->assertOk();
        $this->postNative($a,'start',$tb,$request)->assertForbidden();
        $start=$this->postNative($a,'start',$ta,$request)->assertOk()->json();
        $this->postNative($a,'start',$ta,$request)->assertOk()->assertExactJson($start);
        $this->postNative($a,'start',$ta,array_replace($request,['width'=>500]))->assertForbidden();
        $foreign=$this->postNative($b,'start',$tb,$request)->assertOk()->json();
        self::assertNotSame($start['run_id'],$foreign['run_id']);
        $transitions=[['tick'=>0,'mask'=>1]];
        $this->postNative($b,'complete',$tb,['run'=>$start['run_id'],'ticks'=>1,'transitions'=>$transitions])->assertForbidden();
        $this->postNative($a,'complete',$ta,['run'=>$start['run_id'],'ticks'=>1,'transitions'=>$transitions,'score'=>99999])->assertForbidden();
        // Locate the exact terminal tick using the existing verifier, not a mock score.
        $low=1;$high=$verifier->rules()['maxTicks'];$result=null;$ticks=0;
        $week=$version===\Domain\Arcade\WeeklyContent::version('dino-run')?\Domain\Arcade\WeeklyContent::index($clock->at):null;
        while ($low<=$high) {
            $ticks=intdiv($low+$high,2);
            try {$result=$verifier->verify($start['seed'],420,$ticks,$transitions,$week,'darya');break;}
            catch (\Illuminate\Validation\ValidationException $e) {
                $message=$e->errors()['replay'][0]??'';
                if ($message==='Replay ends before game over.') $low=$ticks+1;
                elseif ($message==='Replay continues after game over.') $high=$ticks-1;
                else throw $e;
            }
        }
        self::assertNotNull($result);
        $clock->at=$clock->at->modify('+'.(int)ceil($ticks/60).' seconds');
        $complete=['run'=>$start['run_id'],'ticks'=>$ticks,'transitions'=>$transitions];
        $expected=['run_id'=>$start['run_id'],'status'=>'verified','score'=>$result['score'],'ticks'=>$ticks,'passed'=>$result['passed']];
        $this->postNative($a,'complete',$ta,$complete)->assertOk()->assertExactJson($expected);
        $this->postNative($a,'complete',$ta,$complete)->assertOk()->assertExactJson($expected);
        self::assertSame(1,DB::table('dea_native_replays')->count());
        DB::table('dea_native_runs')->where('tenant_id',$a->tenantId->value)->where('id',$start['run_id'])->increment('score');
        $this->postNative($a,'complete',$ta,$complete)->assertForbidden();
        foreach (['arcade_players','arcade_runs','arcade_replays','arcade_coupons','dea_competition_scores','dea_competition_reservations'] as $table) self::assertSame(0,DB::table($table)->count(),$table);
    }
}
