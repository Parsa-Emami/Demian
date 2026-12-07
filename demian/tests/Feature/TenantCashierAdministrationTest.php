<?php
declare(strict_types=1);
namespace Tests\Feature;

use App\Application\Tenancy\ContextDenied;
use App\Application\Tenancy\TenantAdministration;
use App\Http\Tenancy\TenantCashierController;
use App\Infrastructure\Tenancy\DatabaseTenantCashier;
use App\Services\Arcade\InCafeCouponService;
use Domain\Tenancy\Staff\MembershipState;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Str;
use Tests\Support\Dea21Fixture as F;
use Tests\TestCase;

final class TenantCashierAdministrationTest extends TestCase
{
    use RefreshDatabase;
    protected function setUp(): void
    {
        parent::setUp();F::enable();
        Route::match(['GET','POST'],'/_dea21-fixture/cashier',TenantCashierController::class);
    }
    private function url($p): string { return 'https://'.$p->host->value.'/_dea21-fixture/cashier'; }
    private function sale(string $code,?string $key=null,string $ticket='ticket-1001'): array
    {
        return ['action'=>'redeem','code'=>$code,'confirmed'=>true,'currency'=>'IRR','request_key'=>$key??(string)Str::uuid(),'subtotal_minor'=>10000,'ticket_ref'=>$ticket];
    }
    public function test_default_off_and_cross_tenant_role_unmapped_and_selector_denial(): void
    {
        [$a,$oa]=F::tenant(1);[$b,$ob]=F::tenant(2);
        [, $ta]=F::cashier($a,$oa,3,'checkout-1');[, $tb]=F::cashier($b,$ob,4,'checkout-2');
        [, $code]=F::coupon($a,1);[, $unmapped]=F::coupon($a,2,false);
        $h=['Authorization'=>'Bearer '.$ta];$url=$this->url($a);
        $this->getJson($url,$h)->assertOk()->assertJsonPath('branch.name','Checkout 1');
        $this->get($url,$h)->assertOk()->assertSee('داشبورد آزمایشی صندوق‌دار')->assertDontSee($ta);
        $this->getJson($url,['Authorization'=>'Bearer '.$oa])->assertForbidden();
        $this->getJson($url,['Authorization'=>'Bearer '.$tb])->assertForbidden();
        $this->postJson($this->url($b),['action'=>'inspect','code'=>$code],['Authorization'=>'Bearer '.$tb])->assertForbidden();
        $this->postJson($url,['action'=>'inspect','code'=>$unmapped],$h)->assertForbidden();
        $this->postJson($url,['action'=>'inspect','code'=>'https://foreign.example.test/'],$h)->assertForbidden();
        $this->postJson($url,$this->sale($code)+['branch_id'=>$b->branchId->value],$h)->assertForbidden();
        $response=$this->postJson($url,['action'=>'inspect','code'=>$code],$h)->assertOk()->assertJsonPath('state','valid')->assertHeader('X-Frame-Options','DENY');
        self::assertArrayNotHasKey('owner_name',$response->json());self::assertArrayNotHasKey('code_suffix',$response->json());
        config(['demian-coupons.dea21_fixture_enabled'=>false]);
        $this->postJson($url,$this->sale($code),$h)->assertForbidden();
        $this->assertDatabaseCount('arcade_coupon_redemptions',0);
    }
    public function test_exact_retry_single_financial_effect_and_changed_payload_conflicts(): void
    {
        [$p,$owner]=F::tenant(1);[, $token]=F::cashier($p,$owner,3,'checkout-1');[, $other]=F::cashier($p,$owner,4,'checkout-1');
        [$id,$code]=F::coupon($p,1);[, $second]=F::coupon($p,2);
        $url=$this->url($p);$h=['Authorization'=>'Bearer '.$token];$sale=$this->sale($code);
        $first=$this->postJson($url,$sale,$h)->assertOk()->assertJsonPath('discount_minor',2000)->assertJsonPath('idempotent_replay',false)->json();
        $this->postJson($url,$sale,$h)->assertOk()->assertJsonPath('receipt_id',$first['receipt_id'])->assertJsonPath('idempotent_replay',true);
        $this->postJson($url,array_replace($sale,['subtotal_minor'=>10001]),$h)->assertConflict();
        $this->postJson($url,array_replace($sale,['currency'=>'USD']),$h)->assertForbidden();
        $this->postJson($url,$sale,['Authorization'=>'Bearer '.$other])->assertConflict();
        $this->postJson($url,$this->sale($second),$h)->assertConflict();
        $this->assertDatabaseCount('arcade_coupon_redemptions',1);$this->assertDatabaseCount('arcade_cashier_requests',1);$this->assertDatabaseCount('dea_cashier_receipt_links',1);
        $this->assertDatabaseHas('arcade_coupons',['id'=>$id,'status'=>'redeemed']);
        self::assertSame(1,DB::table('arcade_coupon_events')->where('event_type','redeemed_in_cafe')->count());
        self::assertSame(1,DB::table('dea_authorization_audit')->where('permission','cashier.coupon.redeem')->count());
    }
    public function test_old_receipt_is_preserved_and_legacy_replay_does_not_gain_bridge_authority(): void
    {
        [$p,$owner]=F::tenant(1);[, $token,$legacy]=F::cashier($p,$owner,3,'checkout-1');
        [$id,$code]=F::coupon($p,1);$sale=$this->sale($code);
        $old=app(InCafeCouponService::class)->redeem($legacy,$code,$sale['ticket_ref'],10000,$sale['request_key']);
        $row=(array)DB::table('arcade_coupon_redemptions')->where('id',$old['receipt_id'])->first();
        $this->postJson($this->url($p),$sale,['Authorization'=>'Bearer '.$token])->assertForbidden();
        self::assertSame($row,(array)DB::table('arcade_coupon_redemptions')->where('id',$old['receipt_id'])->first());
        $this->assertDatabaseCount('dea_cashier_receipt_links',0);
        $this->assertDatabaseCount('arcade_coupon_redemptions',1);
    }
    public function test_revoked_or_mismatched_legacy_and_dea_credentials_fail_closed(): void
    {
        [$p,$owner]=F::tenant(1);[$member,$token,$legacy]=F::cashier($p,$owner,3,'checkout-1');[, $code]=F::coupon($p,1);
        $url=$this->url($p);$h=['Authorization'=>'Bearer '.$token];
        DB::table('arcade_cashier_staff')->where('id',$legacy)->update(['branch_id'=>'other-branch']);
        $this->postJson($url,$this->sale($code),$h)->assertForbidden();
        DB::table('arcade_cashier_staff')->where('id',$legacy)->update(['branch_id'=>'checkout-1','is_active'=>false]);
        $this->postJson($url,$this->sale($code),$h)->assertForbidden();
        DB::table('arcade_cashier_staff')->where('id',$legacy)->update(['is_active'=>true]);
        app(TenantAdministration::class)->changeMembership($p->host->value,$owner,$member,MembershipState::Suspended,2);
        $this->postJson($url,$this->sale($code),$h)->assertForbidden();
        $this->assertDatabaseCount('arcade_coupon_redemptions',0);
    }

    public function test_sibling_branch_cannot_access_coupon_even_with_same_tenant(): void
    {
        [$p,$owner]=F::tenant(1);[, $token]=F::cashier($p,$owner,3,'checkout-1');[$id,$code]=F::coupon($p,1);
        $branch=new \Domain\Tenancy\Branch\BranchId(F::id(2,2));
        $owners=app(\App\Infrastructure\Tenancy\DatabaseOrganizationOwner::class);
        $owners->registerBranch($p->host->value,$owner,$branch,new \Domain\Tenancy\OrganizationName('Sibling checkout'));
        $owners->changeBranch($p->host->value,$owner,$branch,\Domain\Tenancy\Branch\BranchState::Active,1);
        DB::table('dea_cashier_branch_links')->insert(['tenant_id'=>$p->tenantId->value,'branch_id'=>$branch->value,'legacy_branch'=>'checkout-sibling','evidence_digest'=>str_repeat('b',64)]);
        DB::table('dea_cashier_coupon_links')->where('coupon_id',$id)->update(['branch_id'=>$branch->value]);
        $h=['Authorization'=>'Bearer '.$token];$url=$this->url($p);
        $this->postJson($url,['action'=>'inspect','code'=>$code],$h)->assertForbidden();
        $this->postJson($url,$this->sale($code),$h)->assertForbidden();
        DB::table('dea_cashier_coupon_links')->where('coupon_id',$id)->update(['branch_id'=>$p->branchId->value]);
        $this->postJson($url,$this->sale($code),$h)->assertOk();
        $this->assertDatabaseCount('arcade_coupon_redemptions',1);
        $this->assertDatabaseCount('dea_cashier_receipt_links',1);
    }

    public function test_scoped_receipt_foreign_keys_reject_cross_tenant_reassignment(): void
    {
        [$a,$oa]=F::tenant(1);[$b,$ob]=F::tenant(2);
        [, $ta]=F::cashier($a,$oa,3,'checkout-1');[$mb,]=F::cashier($b,$ob,4,'checkout-2');
        [, $code]=F::coupon($a,1);
        $result=$this->postJson($this->url($a),$this->sale($code),['Authorization'=>'Bearer '.$ta])->assertOk()->json();
        $before=(array)DB::table('dea_cashier_receipt_links')->where('receipt_id',$result['receipt_id'])->first();
        try {
            DB::transaction(fn()=>DB::table('dea_cashier_receipt_links')->where('receipt_id',$result['receipt_id'])->update(['tenant_id'=>$b->tenantId->value,'branch_id'=>$b->branchId->value,'membership_id'=>$mb->value]));
            self::fail('Foreign receipt reassignment accepted.');
        } catch (\Illuminate\Database\QueryException $e) {
            self::assertSame('23',substr((string)$e->getCode(),0,2));
        }
        self::assertSame($before,(array)DB::table('dea_cashier_receipt_links')->where('receipt_id',$result['receipt_id'])->first());
    }
}
