<?php
declare(strict_types=1);
namespace Tests\Feature;

use App\Infrastructure\Tenancy\LegacyLinkReadiness;
use App\Infrastructure\Tenancy\DatabaseTenantCashier;
use Domain\Tenancy\Scope;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\Support\Dea21Fixture as F;
use Tests\TestCase;

final class LegacyLinkReadinessTest extends TestCase
{
    use RefreshDatabase;
    public function test_unmapped_conflicting_and_redeemed_records_are_diagnosed_without_mutation(): void
    {
        F::enable();
        [$a,$oa]=F::tenant(1);[$b,$ob]=F::tenant(2);
        [, $cashier]=F::cashier($a,$oa,3,'checkout-1');
        [$coupon,$code]=F::coupon($a,1);
        config(['dea-player-boundary.fixture_enabled'=>true]);
        $s=app(LegacyLinkReadiness::class);$platform=Scope::platform();
        $before=$s->inspect($platform);
        self::assertSame('blocked',$before['status']);
        self::assertSame(1,$before['issues']['player_unmapped']);
        self::assertSame(1,$before['issues']['coupon_owner_conflict']);
        self::assertSame('5000',$before['diagnostic_totals_by_currency']['IRR']['issued_cap_minor']);
        DB::table('dea_identities')->insert(['id'=>F::id(7,1),'kind'=>'player','login'=>null,'password_hash'=>null,'enabled'=>true,'revision'=>1]);
        DB::table('dea_player_memberships')->insert(['tenant_id'=>$a->tenantId->value,'id'=>F::id(8,1),'identity_id'=>F::id(7,1),'state'=>'active']);
        DB::table('dea_competition_player_links')->insert(['tenant_id'=>$a->tenantId->value,'membership_id'=>F::id(8,1),'legacy_player_id'=>DB::table('arcade_coupons')->where('id',$coupon)->value('player_id'),'evidence_digest'=>str_repeat('a',64)]);
        $clean=$s->inspect($platform);
        self::assertSame('no_listed_conflicts',$clean['status']);
        self::assertFalse($clean['ownership_approved']);
        DB::table('dea_cashier_coupon_links')->where('coupon_id',$coupon)->update(['tenant_id'=>$b->tenantId->value,'branch_id'=>$b->branchId->value]);
        self::assertSame(1,$s->inspect($platform)['issues']['coupon_owner_conflict']);
        DB::table('dea_cashier_coupon_links')->where('coupon_id',$coupon)->update(['tenant_id'=>$a->tenantId->value,'branch_id'=>$a->branchId->value]);
        app(DatabaseTenantCashier::class)->redeem($a->host->value,$cashier,$code,'fixture-receipt-01',10000,(string)Str::uuid(),'IRR');
        $result=$s->inspect($platform);
        self::assertSame('no_listed_conflicts',$result['status']);
        self::assertSame(['receipt_discount_minor'=>'2000','receipt_subtotal_minor'=>'10000'],$result['diagnostic_totals_by_currency']['IRR']);
        DB::table('arcade_coupon_redemptions')->where('coupon_id',$coupon)->update(['currency'=>'EUR']);
        self::assertSame(1,$s->inspect($platform)['issues']['receipt_amount_invalid']);
        self::assertSame(1,DB::table('arcade_coupon_redemptions')->count());
        self::assertSame('EUR',DB::table('arcade_coupon_redemptions')->where('coupon_id',$coupon)->value('currency'));
    }
}
