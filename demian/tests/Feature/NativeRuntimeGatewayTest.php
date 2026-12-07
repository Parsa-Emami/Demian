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
}
