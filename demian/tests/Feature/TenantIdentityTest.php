<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Application\Tenancy\ContextDenied;
use App\Application\Tenancy\StaffSessionService;
use App\Http\Tenancy\StaffBearerContext;
use App\Infrastructure\Tenancy\DatabaseIdentityProvisioner;
use DateTimeImmutable;
use Domain\Shared\Clock;
use Domain\Tenancy\OrganizationName;
use Domain\Tenancy\Player\PlayerIdentityId;
use Domain\Tenancy\Player\PlayerMembershipId;
use Domain\Tenancy\Scope;
use Domain\Tenancy\Staff\MembershipId;
use Domain\Tenancy\Staff\MembershipState;
use Domain\Tenancy\Staff\StaffId;
use Domain\Tenancy\Staff\StaffMembership;
use Domain\Tenancy\Staff\StaffMembershipRepository;
use Domain\Tenancy\Staff\StaffRole;
use Domain\Tenancy\Tenant;
use Domain\Tenancy\TenantConcurrencyConflict;
use Domain\Tenancy\TenantId;
use Domain\Tenancy\TenantRepository;
use Domain\Tenancy\TenantState;
use DomainException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

final class TenantIdentityTest extends TestCase
{
    use RefreshDatabase;

    private const PASSWORD='Fixture-only-passphrase-2026';

    private function clock(): Clock
    {
        $clock=new class implements Clock {
            public DateTimeImmutable $at;
            public function __construct() { $this->at=new DateTimeImmutable('2026-12-07T12:00:00Z'); }
            public function now(): DateTimeImmutable { return $this->at; }
        };
        $this->app->instance(Clock::class,$clock);
        return $clock;
    }

    private function staffId(): StaffId { return new StaffId('32345678-1234-4abc-8def-123456789ab1'); }
    private function memberId(): MembershipId { return new MembershipId('42345678-1234-4abc-8def-123456789ab1'); }

    private function tenant(int $n): Tenant
    {
        $at=app(Clock::class)->now();$p=Scope::platform();$tr=app(TenantRepository::class);
        $t=Tenant::register($p,new TenantId('12345678-1234-4abc-8def-123456789ab'.$n),new OrganizationName('Cafe '.$n),$at);
        $tr->insert($p,$t);$t=$t->transition($p,TenantState::Active,$at);$tr->replace($p,$t,1);
        DB::table('dea_verified_hosts')->insert(['host'=>'cafe'.$n.'.example.test','tenant_id'=>$t->snapshot()->id->value,'verified_at'=>'2026-12-07T11:00:00.000000Z','revoked_at'=>null]);
        return $t;
    }

    private function member(Tenant $t): StaffMembership
    {
        $at=app(Clock::class)->now();$s=Scope::tenant($t->snapshot()->id);$r=app(StaffMembershipRepository::class);
        $m=StaffMembership::invite($t,$s,$this->memberId(),$this->staffId(),StaffRole::OrganizationAdmin,null,$at);
        $r->insert($t,$s,$m);$m=$m->transition($t,$s,null,MembershipState::Active,$at);$r->replace($t,$s,$m,1);
        return $m;
    }

    private function fixture(): array
    {
        $this->clock();$a=$this->tenant(1);$b=$this->tenant(2);
        app(DatabaseIdentityProvisioner::class)->createStaff(Scope::platform(),$this->staffId(),'staff.fixture',self::PASSWORD);
        $m=$this->member($a);$this->member($b);
        return [$a,$b,$m,app(StaffSessionService::class)];
    }

    private function denies(callable $action,string $type=ContextDenied::class): void
    {
        try { $action(); } catch (DomainException|TenantConcurrencyConflict $e) { self::assertInstanceOf($type,$e);return; }
        self::fail('Expected identity operation denial.');
    }

    public function test_credentials_and_session_are_hashed_and_tenant_bound(): void
    {
        [$a,$b,$m,$s]=$this->fixture();
        $hash=DB::table('dea_identities')->where('id',$this->staffId()->value)->value('password_hash');
        self::assertNotSame(self::PASSWORD,$hash);self::assertTrue(password_verify(self::PASSWORD,$hash));
        $grant=$s->signIn('cafe1.example.test','staff.fixture',self::PASSWORD,$this->memberId());
        self::assertSame(64,strlen($grant->token()));
        self::assertSame(hash('sha256','dea-staff-session-v1|'.$grant->token()),DB::table('dea_staff_sessions')->value('token_digest'));
        self::assertSame('[redacted]',$grant->__debugInfo()['token']);
        self::assertTrue($s->authenticate('cafe1.example.test',$grant->token())->tenantId->equals($a->snapshot()->id));
        $this->denies(fn()=>$s->authenticate('cafe2.example.test',$grant->token()));
        $this->denies(fn()=>$s->rotate('cafe2.example.test',$grant->token()));
        $this->denies(fn()=>$s->revoke('cafe2.example.test',$grant->token()));
        $this->denies(fn()=>$s->signIn('cafe1.example.test','staff.fixture','incorrect-password',$this->memberId()));
        $this->denies(fn()=>$s->signIn('unknown.example.test','staff.fixture',self::PASSWORD,$this->memberId()));
    }

    public function test_rotation_invalidates_old_token_and_preserves_absolute_expiry(): void
    {
        [,,,$s]=$this->fixture();
        $first=$s->signIn('cafe1.example.test','staff.fixture',self::PASSWORD,$this->memberId());
        $next=$s->rotate('cafe1.example.test',$first->token());
        self::assertNotSame($first->token(),$next->token());self::assertEquals($first->expiresAt,$next->expiresAt);
        $this->denies(fn()=>$s->authenticate('cafe1.example.test',$first->token()));
        $this->denies(fn()=>$s->rotate('cafe1.example.test',$first->token()));
        $s->authenticate('cafe1.example.test',$next->token());
        $s->revoke('cafe1.example.test',$next->token());
        $this->denies(fn()=>$s->authenticate('cafe1.example.test',$next->token()));
        self::assertSame(1,DB::table('dea_staff_sessions')->count());
    }

    public function test_expiry_and_membership_revision_invalidate_session(): void
    {
        [$a,,$m,$s]=$this->fixture();
        $grant=$s->signIn('cafe1.example.test','staff.fixture',self::PASSWORD,$this->memberId());
        $r=app(StaffMembershipRepository::class);$scope=Scope::tenant($a->snapshot()->id);$at=app(Clock::class)->now();
        $paused=$m->transition($a,$scope,null,MembershipState::Suspended,$at);$r->replace($a,$scope,$paused,2);
        $this->denies(fn()=>$s->authenticate('cafe1.example.test',$grant->token()));
        $r->replace($a,$scope,$paused->transition($a,$scope,null,MembershipState::Active,$at),3);
        $this->denies(fn()=>$s->authenticate('cafe1.example.test',$grant->token()));
        $fresh=$s->signIn('cafe1.example.test','staff.fixture',self::PASSWORD,$this->memberId());
        app(Clock::class)->at=$fresh->expiresAt;
        $this->denies(fn()=>$s->authenticate('cafe1.example.test',$fresh->token()));
    }

    public function test_tenant_suspend_resume_and_host_revocation_invalidate_old_context(): void
    {
        [$a,,$m,$s]=$this->fixture();
        $grant=$s->signIn('cafe1.example.test','staff.fixture',self::PASSWORD,$this->memberId());
        $r=app(TenantRepository::class);$platform=Scope::platform();$at=app(Clock::class)->now();
        $paused=$a->transition($platform,TenantState::Suspended,$at);$r->replace($platform,$paused,2);
        $this->denies(fn()=>$s->authenticate('cafe1.example.test',$grant->token()));
        $r->replace($platform,$paused->transition($platform,TenantState::Active,$at),3);
        $this->denies(fn()=>$s->authenticate('cafe1.example.test',$grant->token()));
        $fresh=$s->signIn('cafe1.example.test','staff.fixture',self::PASSWORD,$this->memberId());
        DB::table('dea_verified_hosts')->where('host','cafe1.example.test')->update(['revoked_at'=>'2026-12-07T12:00:00.000000Z']);
        $this->denies(fn()=>$s->authenticate('cafe1.example.test',$fresh->token()));
    }

    public function test_player_membership_is_explicit_scoped_and_not_staff_authentication(): void
    {
        [$a,$b]=$this->fixture();$p=app(DatabaseIdentityProvisioner::class);
        $id=new PlayerIdentityId('32345678-1234-4abc-8def-123456789ab2');$membership=new PlayerMembershipId('52345678-1234-4abc-8def-123456789ab1');
        $p->createPlayer(Scope::platform(),$id);
        $p->linkPlayer(Scope::platform(),$a,$membership,$id);
        self::assertTrue($id->equals($p->findPlayer($a,Scope::tenant($a->snapshot()->id),$membership)));
        self::assertNull($p->findPlayer($b,Scope::tenant($b->snapshot()->id),$membership));
        $this->denies(fn()=>$p->findPlayer($a,Scope::tenant($b->snapshot()->id),$membership),DomainException::class);
        $this->denies(fn()=>$p->linkPlayer(Scope::platform(),$b,$membership,new PlayerIdentityId($this->staffId()->value)),TenantConcurrencyConflict::class);
        $this->denies(fn()=>$p->linkPlayer(Scope::tenant($a->snapshot()->id),$a,$membership,$id),DomainException::class);
        $p->linkPlayer(Scope::platform(),$b,$membership,$id);
        self::assertSame(2,DB::table('dea_player_memberships')->count());
    }

    public function test_http_adapter_requires_single_bearer_and_rejects_scope_selectors(): void
    {
        [,,,$s]=$this->fixture();
        $grant=$s->signIn('cafe1.example.test','staff.fixture',self::PASSWORD,$this->memberId());
        $adapter=app(StaffBearerContext::class);
        $q=Request::create('https://cafe1.example.test/');$q->headers->set('Authorization','Bearer '.$grant->token());
        self::assertSame('cafe1.example.test',$adapter->authenticate($q)->host->value);
        $q->headers->set('X-Tenant-ID','foreign');$this->denies(fn()=>$adapter->authenticate($q));$q->headers->remove('X-Tenant-ID');
        $q->headers->set('Authorization',['Bearer '.$grant->token(),'Bearer '.$grant->token()]);$this->denies(fn()=>$adapter->authenticate($q));
        $q->headers->remove('Authorization');$q->setLaravelSession(app('session.store'));$q->session()->put('token',$grant->token());$this->denies(fn()=>$adapter->authenticate($q));
        $q=Request::create('https://cafe2.example.test/');$q->headers->set('Authorization','Bearer '.$grant->token());$this->denies(fn()=>$adapter->authenticate($q));
    }

    public function test_identity_disable_and_host_reverification_invalidate_existing_grants(): void
    {
        [,,,$s]=$this->fixture();
        $grant=$s->signIn('cafe1.example.test','staff.fixture',self::PASSWORD,$this->memberId());
        DB::table('dea_verified_hosts')->where('host','cafe1.example.test')->update(['verified_at'=>'2026-12-07T11:30:00.000000Z']);
        $this->denies(fn()=>$s->authenticate('cafe1.example.test',$grant->token()));
        $fresh=$s->signIn('cafe1.example.test','staff.fixture',self::PASSWORD,$this->memberId());
        app(DatabaseIdentityProvisioner::class)->disableStaff(Scope::platform(),$this->staffId());
        $this->denies(fn()=>$s->authenticate('cafe1.example.test',$fresh->token()));
        $this->denies(fn()=>$s->signIn('cafe1.example.test','staff.fixture',self::PASSWORD,$this->memberId()));
        DB::table('dea_identities')->where('id',$this->staffId()->value)->update(['enabled'=>true]);
        $this->denies(fn()=>$s->authenticate('cafe1.example.test',$fresh->token()));
    }

    public function test_grant_refuses_serialization(): void
    {
        [,,,$s]=$this->fixture();
        $grant=$s->signIn('cafe1.example.test','staff.fixture',self::PASSWORD,$this->memberId());
        $this->expectException(\LogicException::class);
        serialize($grant);
    }
}
