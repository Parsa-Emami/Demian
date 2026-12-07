<?php
declare(strict_types=1);
namespace Tests\Feature;

use App\Application\Tenancy\StaffSessionService;
use App\Application\Tenancy\TenantAdministration;
use App\Http\Tenancy\StaffLifecycleController;
use App\Infrastructure\Tenancy\DatabaseIdentityProvisioner;
use Domain\Tenancy\Scope;
use Domain\Tenancy\Staff\MembershipId;
use Domain\Tenancy\Staff\MembershipState;
use Domain\Tenancy\Staff\StaffId;
use Domain\Tenancy\TenantConcurrencyConflict;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;
use Tests\Support\Dea21Fixture as F;
use Tests\TestCase;

final class StaffInvitationLifecycleTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        config(['demian-coupons.dea22_fixture_enabled'=>true]);
        Route::post('/_dea22-fixture/staff',StaffLifecycleController::class);
    }
    private function url($p): string { return 'https://'.$p->host->value.'/_dea22-fixture/staff'; }
    private function headers(string $token): array { return ['Authorization'=>'Bearer '.$token]; }
    private function issue($p,string $owner,int $n): array
    {
        $staff=new StaffId(F::id(3,$n));$member=F::id(4,$n);
        app(DatabaseIdentityProvisioner::class)->createStaff(Scope::platform(),$staff,'fixture.invitation'.$n,F::PASSWORD);
        return $this->postJson($this->url($p),['action'=>'invite','membership_id'=>$member,'role'=>'cashier','staff_id'=>$staff->value,'target_branch'=>$p->branchId->value],$this->headers($owner))->assertCreated()->assertHeader('X-Frame-Options','DENY')->json();
    }
    private function acceptance(array $grant,int $n): array
    {
        return ['action'=>'accept','membership_id'=>$grant['membership_id'],'secret'=>$grant['secret'],'login'=>'fixture.invitation'.$n,'password'=>F::PASSWORD];
    }
    public function test_recipient_acceptance_and_replay_protection(): void
    {
        [$p,$owner]=F::tenant(1);$grant=$this->issue($p,$owner,7);$id=new MembershipId($grant['membership_id']);
        self::assertNotSame($grant['secret'],DB::table('dea_staff_invitations')->value('secret_digest'));
        try {
            app(TenantAdministration::class)->changeMembership($p->host->value,$owner,$id,MembershipState::Active,1);
            self::fail('Managed invitation bypassed.');
        } catch (TenantConcurrencyConflict) {}
        $body=$this->acceptance($grant,7);
        $this->postJson($this->url($p),array_replace($body,['secret'=>str_repeat('a',64)]))->assertForbidden();
        $this->postJson($this->url($p),array_replace($body,['password'=>'wrong-password-123']))->assertForbidden();
        $this->postJson($this->url($p),$body)->assertOk()->assertJsonPath('revision',2);
        $this->postJson($this->url($p),$body)->assertForbidden();
        self::assertSame(1,DB::table('dea_authorization_audit')->where('permission','staff.invitation.accept')->count());
        app(StaffSessionService::class)->signIn($p->host->value,'fixture.invitation7',F::PASSWORD,$id);
    }
    public function test_cross_host_cancel_expiry_and_default_off(): void
    {
        [$p,$owner]=F::tenant(1);[$other,$otherOwner]=F::tenant(2);
        $grant=$this->issue($p,$owner,7);$body=$this->acceptance($grant,7);
        $this->postJson($this->url($other),$body)->assertForbidden();
        $this->postJson($this->url($other),['action'=>'change','membership_id'=>$grant['membership_id'],'state'=>'revoked','revision'=>1],$this->headers($otherOwner))->assertForbidden();
        $this->postJson($this->url($p),['action'=>'change','membership_id'=>$grant['membership_id'],'state'=>'revoked','revision'=>1],$this->headers($owner))->assertOk();
        $this->postJson($this->url($p),$body)->assertForbidden();
        $this->assertDatabaseHas('dea_staff_invitations',['membership_id'=>$grant['membership_id'],'state'=>'cancelled']);
        $next=$this->issue($p,$owner,8);
        DB::table('dea_staff_invitations')->where('membership_id',$next['membership_id'])->update(['expires_at'=>'2000-01-01T00:00:00.000000Z']);
        $this->postJson($this->url($p),$this->acceptance($next,8))->assertForbidden();
        config(['demian-coupons.dea22_fixture_enabled'=>false]);
        $this->postJson($this->url($p),$this->acceptance($next,8))->assertForbidden();
    }

    public function test_attempt_window_is_persisted_and_expires(): void
    {
        [$p,$owner]=F::tenant(1);$grant=$this->issue($p,$owner,7);
        $url=$this->url($p);$body=$this->acceptance($grant,7);
        for ($n=0;$n<5;$n++) $this->postJson($url,array_replace($body,['password'=>'wrong-password-123']))->assertForbidden();
        $this->postJson($url,$body)->assertForbidden();
        $this->assertDatabaseHas('dea_staff_invitations',['tenant_id'=>$p->tenantId->value,'membership_id'=>$grant['membership_id'],'attempt_count'=>5,'state'=>'pending']);
        $old=\App\Infrastructure\Tenancy\TenantRows::stamp(app(\Domain\Shared\Clock::class)->now()->modify('-61 seconds'));
        DB::table('dea_staff_invitations')->where('tenant_id',$p->tenantId->value)->where('membership_id',$grant['membership_id'])->update(['attempt_window_at'=>$old]);
        $this->postJson($url,$body)->assertOk();
        $this->assertDatabaseHas('dea_staff_invitations',['tenant_id'=>$p->tenantId->value,'membership_id'=>$grant['membership_id'],'attempt_count'=>1,'state'=>'accepted']);
    }
}
