<?php
declare(strict_types=1);
namespace Tests\Support;

use App\Application\Tenancy\HostName;
use App\Application\Tenancy\ProvisioningApproval;
use App\Application\Tenancy\ProvisioningPlan;
use App\Application\Tenancy\StaffSessionService;
use App\Application\Tenancy\TenantAdministration;
use App\Infrastructure\Tenancy\DatabaseIdentityProvisioner;
use App\Infrastructure\Tenancy\DatabaseTenantProvisioning;
use Domain\Shared\Clock;
use Domain\Tenancy\Branch\BranchId;
use Domain\Tenancy\OrganizationName;
use Domain\Tenancy\Scope;
use Domain\Tenancy\Staff\MembershipId;
use Domain\Tenancy\Staff\MembershipState;
use Domain\Tenancy\Staff\StaffId;
use Domain\Tenancy\Staff\StaffRole;
use Domain\Tenancy\TenantId;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

final class Dea21Fixture
{
    public const PASSWORD='Fixture-only-dea21-2026';
    public static function id(int $kind,int $n): string { return $kind.'2345678-1234-4abc-8def-'.str_pad((string)$n,12,'0',STR_PAD_LEFT); }
    public static function enable(): void
    {
        if (!app()->environment('testing')) throw new \RuntimeException('Fixture only.');
        config(['demian-coupons.dea21_fixture_enabled'=>true,'demian-coupons.cafe_enabled'=>true,'demian-coupons.policy_approved'=>true,'demian-coupons.cafe_receipt_hash_key'=>str_repeat('R',48),'demian-coupons.economics_required'=>false]);
    }
    public static function tenant(int $n): array
    {
        $p=new ProvisioningPlan(new TenantId(self::id(1,$n)),new OrganizationName('Cashier lab '.$n),new StaffId(self::id(3,$n)),new MembershipId(self::id(4,1)),new BranchId(self::id(2,1)),new OrganizationName('Checkout '.$n),new HostName('checkout'.$n.'.example.test'));
        $platform=Scope::platform();$r=app(DatabaseTenantProvisioning::class);
        app(DatabaseIdentityProvisioner::class)->createStaff($platform,$p->ownerId,'fixture.dea21.owner'.$n,self::PASSWORD);
        $r->prepare($platform,$p);$r->activate($platform,$p,new ProvisioningApproval($p->tenantId,$p->host,$p->fingerprint(),str_repeat('a',64),app(Clock::class)->now()));
        DB::table('dea_cashier_branch_links')->insert(['tenant_id'=>$p->tenantId->value,'branch_id'=>$p->branchId->value,'legacy_branch'=>'checkout-'.$n,'evidence_digest'=>str_repeat('b',64)]);
        return [$p,app(StaffSessionService::class)->signIn($p->host->value,'fixture.dea21.owner'.$n,self::PASSWORD,$p->ownerMembershipId)->token()];
    }
    public static function cashier(ProvisioningPlan $p,string $owner,int $n,string $legacyBranch): array
    {
        $staff=new StaffId(self::id(3,$n));$member=new MembershipId(self::id(4,$n));
        app(DatabaseIdentityProvisioner::class)->createStaff(Scope::platform(),$staff,'fixture.cashier'.$n,self::PASSWORD);
        $admin=app(TenantAdministration::class);
        $admin->invite($p->host->value,$owner,$member,$staff,StaffRole::Cashier,$p->branchId);
        $admin->changeMembership($p->host->value,$owner,$member,MembershipState::Active,1);
        $legacy=DB::table('arcade_cashier_staff')->insertGetId(['username'=>'legacy.fixture'.$n,'display_name'=>'Fixture operator','password_hash'=>Hash::make(self::PASSWORD),'role'=>'cashier','branch_id'=>$legacyBranch,'is_active'=>true,'session_version'=>1,'created_at'=>now(),'updated_at'=>now()]);
        DB::table('dea_cashier_membership_links')->insert(['tenant_id'=>$p->tenantId->value,'membership_id'=>$member->value,'branch_id'=>$p->branchId->value,'legacy_cashier_id'=>$legacy,'evidence_digest'=>str_repeat('c',64)]);
        return [$member,app(StaffSessionService::class)->signIn($p->host->value,'fixture.cashier'.$n,self::PASSWORD,$member)->token(),$legacy];
    }
    public static function coupon(ProvisioningPlan $p,int $n,bool $link=true): array
    {
        $player=self::id(6,$n);
        DB::table('arcade_players')->insert(['id'=>$player,'display_name'=>'Private fixture '.$n,'token_hash'=>hash('sha256','fixture-player-'.$n),'created_at'=>now(),'updated_at'=>now()]);
        $code='DMC-'.strtoupper(bin2hex(random_bytes(16)));
        $issuer=DB::table('arcade_cashier_staff')->insertGetId(['username'=>'gift.fixture'.$n,'display_name'=>'Fixture issuer','password_hash'=>Hash::make(self::PASSWORD),'role'=>'super_admin','branch_id'=>'fixture-issuer','is_active'=>true,'session_version'=>1,'created_at'=>now(),'updated_at'=>now()]);
        $gift=DB::table('arcade_coupon_gifts')->insertGetId(['player_id'=>$player,'request_key'=>(string)Str::uuid(),'request_digest'=>hash('sha256','gift-'.$n),'issuer_id'=>$issuer,'reason'=>'fixture','created_at'=>now()]);
        $id=DB::table('arcade_coupons')->insertGetId(['player_id'=>$player,'winner_id'=>null,'gift_id'=>$gift,'source'=>'gift','code_hash'=>hash('sha256',$code),'code_ciphertext'=>'','policy_version'=>'fixture','discount_percent'=>20,'currency'=>'IRR','min_order_minor'=>1000,'max_discount_minor'=>5000,'status'=>'issued','issued_at'=>now(),'expires_at'=>now()->addDays(2),'created_at'=>now(),'updated_at'=>now()]);
        DB::table('arcade_coupon_events')->insert(['coupon_id'=>$id,'event_type'=>'issued','details'=>json_encode(['source'=>'gift','gift_id'=>$gift],JSON_THROW_ON_ERROR),'created_at'=>now()]);
        if ($link) DB::table('dea_cashier_coupon_links')->insert(['coupon_id'=>$id,'tenant_id'=>$p->tenantId->value,'branch_id'=>$p->branchId->value,'evidence_digest'=>str_repeat('d',64)]);
        return [$id,$code];
    }
}
