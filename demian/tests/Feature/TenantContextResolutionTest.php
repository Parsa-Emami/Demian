<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Application\Tenancy\AuthenticatedStaff;
use App\Application\Tenancy\ContextDenied;
use App\Application\Tenancy\TenantContextResolver;
use App\Http\Tenancy\TenantRequestContext;
use DateTimeImmutable;
use Domain\Shared\Clock;
use Domain\Tenancy\Branch\Branch;
use Domain\Tenancy\Branch\BranchId;
use Domain\Tenancy\Branch\BranchRepository;
use Domain\Tenancy\Branch\BranchState;
use Domain\Tenancy\OrganizationName;
use Domain\Tenancy\Scope;
use Domain\Tenancy\Staff\MembershipId;
use Domain\Tenancy\Staff\MembershipState;
use Domain\Tenancy\Staff\StaffId;
use Domain\Tenancy\Staff\StaffMembership;
use Domain\Tenancy\Staff\StaffMembershipRepository;
use Domain\Tenancy\Staff\StaffRole;
use Domain\Tenancy\Tenant;
use Domain\Tenancy\TenantId;
use Domain\Tenancy\TenantRepository;
use Domain\Tenancy\TenantState;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

final class TenantContextResolutionTest extends TestCase
{
    use RefreshDatabase;

    private function instant(): DateTimeImmutable { return new DateTimeImmutable('2026-12-07T12:00:00Z'); }

    private function reader(): TenantContextResolver
    {
        $clock=$this->createStub(Clock::class);
        $clock->method('now')->willReturn($this->instant());
        $this->app->instance(Clock::class,$clock);
        return app(TenantContextResolver::class);
    }

    private function fixture(int $n=1,bool $branchScoped=true): array
    {
        $at=$this->instant();$platform=Scope::platform();$tr=app(TenantRepository::class);
        $t=Tenant::register($platform,new TenantId('12345678-1234-4abc-8def-123456789ab'.$n),new OrganizationName('Cafe '.$n),$at);
        $tr->insert($platform,$t);$t=$t->transition($platform,TenantState::Active,$at);$tr->replace($platform,$t,1);
        $scope=Scope::tenant($t->snapshot()->id);$b=null;
        if ($branchScoped) {
            $br=app(BranchRepository::class);
            $b=Branch::register($t,$scope,new BranchId('22345678-1234-4abc-8def-123456789ab1'),new OrganizationName('Branch'),$at);
            $br->insert($t,$scope,$b);$b=$b->transition($t,$scope,BranchState::Active,$at);$br->replace($t,$scope,$b,1);
        }
        $mr=app(StaffMembershipRepository::class);
        $m=StaffMembership::invite($t,$scope,new MembershipId('42345678-1234-4abc-8def-123456789ab1'),new StaffId('32345678-1234-4abc-8def-123456789ab1'),$branchScoped?StaffRole::Cashier:StaffRole::OrganizationAdmin,$b,$at);
        $mr->insert($t,$scope,$m);$m=$m->transition($t,$scope,$b,MembershipState::Active,$at);$mr->replace($t,$scope,$m,1);
        $host='cafe'.$n.'.example.test';
        DB::table('dea_verified_hosts')->insert(['host'=>$host,'tenant_id'=>$t->snapshot()->id->value,'verified_at'=>'2026-12-07T11:00:00.000000Z','revoked_at'=>null]);
        $actor=new AuthenticatedStaff($t->snapshot()->id,$m->snapshot()->staffId,$m->snapshot()->id,2,$at->modify('+1 hour'));
        return [$host,$actor,$t,$scope,$b,$m];
    }

    private function denies(callable $action): void
    {
        try { $action(); } catch (ContextDenied $e) {
            self::assertSame('Tenant context unavailable.',$e->getMessage()); return;
        }
        self::fail('Untrusted tenant context accepted.');
    }

    public function test_exact_host_and_fresh_membership_resolve_without_implicit_branch(): void
    {
        [$host,$actor,$t,$scope,$b]=$this->fixture();
        $r=$this->reader()->establish(strtoupper($host),$actor);
        self::assertSame($host,$r->host->value);
        self::assertTrue($r->scope()->tenantId()->equals($t->snapshot()->id));
        self::assertTrue($r->branchId->equals($b->snapshot()->id));
        self::assertSame(StaffRole::Cashier,$r->role);
        [$host2,$actor2]=$this->fixture(2,false);
        self::assertNull($this->reader()->establish($host2,$actor2)->branchId);
    }

    public function test_missing_unknown_invalid_and_spoofed_hosts_fail_closed(): void
    {
        [$host,$actor]=$this->fixture();$r=$this->reader();
        foreach (['','localhost','127.0.0.1','cafe1.example.test:443',$host.'.',' '.$host,$host.',evil.test','evil.test',$host.'.evil.test','https://'.$host,'*.example.test',$host."\n"] as $bad) $this->denies(fn()=>$r->establish($bad,$actor));
        $this->denies(fn()=>$r->establish($host,null));
    }

    public function test_overlapping_ids_and_alternating_requests_never_reuse_context(): void
    {
        [$ha,$a]=$this->fixture();[$hb,$b]=$this->fixture(2);$r=$this->reader();
        self::assertTrue($a->membershipId->equals($b->membershipId));
        $this->denies(fn()=>$r->establish($ha,$b));
        $this->denies(fn()=>$r->establish($hb,$a));
        self::assertTrue($r->establish($ha,$a)->tenantId->equals($a->tenantId));
        self::assertTrue($r->establish($hb,$b)->tenantId->equals($b->tenantId));
        DB::table('dea_verified_hosts')->where('host',$ha)->update(['revoked_at'=>'2026-12-07T12:00:00.000000Z']);
        $this->denies(fn()=>$r->establish($ha,$a));
        self::assertTrue($r->establish($hb,$b)->tenantId->equals($b->tenantId));
    }

    public function test_future_verification_expiry_wrong_staff_and_stale_revision_are_rejected(): void
    {
        [$h,$a]=$this->fixture();$r=$this->reader();
        $this->denies(fn()=>$r->establish($h,new AuthenticatedStaff($a->tenantId,$a->staffId,$a->membershipId,2,$this->instant())));
        $this->denies(fn()=>$r->establish($h,new AuthenticatedStaff($a->tenantId,$a->staffId,$a->membershipId,1,$a->expiresAt)));
        $this->denies(fn()=>$r->establish($h,new AuthenticatedStaff($a->tenantId,new StaffId('32345678-1234-4abc-8def-123456789ab9'),$a->membershipId,2,$a->expiresAt)));
        DB::table('dea_verified_hosts')->where('host',$h)->update(['verified_at'=>'2026-12-08T12:00:00.000000Z']);
        $this->denies(fn()=>$r->establish($h,$a));
    }

    public function test_revoked_membership_reactivation_and_parent_state_are_rechecked(): void
    {
        [$h,$a,$t,$scope,$b,$m]=$this->fixture();$r=$this->reader();
        $mr=app(StaffMembershipRepository::class);
        $s=$m->transition($t,$scope,$b,MembershipState::Suspended,$this->instant());$mr->replace($t,$scope,$s,2);
        $this->denies(fn()=>$r->establish($h,$a));
        $active=$s->transition($t,$scope,$b,MembershipState::Active,$this->instant());$mr->replace($t,$scope,$active,3);
        $this->denies(fn()=>$r->establish($h,$a));
        $fresh=new AuthenticatedStaff($a->tenantId,$a->staffId,$a->membershipId,4,$a->expiresAt);
        self::assertSame(4,$r->establish($h,$fresh)->membershipRevision);
        app(BranchRepository::class)->replace($t,$scope,$b->transition($t,$scope,BranchState::Suspended,$this->instant()),2);
        $this->denies(fn()=>$r->establish($h,$fresh));
        [$h2,$a2,$t2]=$this->fixture(2,false);
        app(TenantRepository::class)->replace(Scope::platform(),$t2->transition(Scope::platform(),TenantState::Suspended,$this->instant()),2);
        $this->denies(fn()=>$r->establish($h2,$a2));
    }

    public function test_http_adapter_never_resolves_header_query_body_or_session_claims(): void
    {
        [$h,$a]=$this->fixture();$adapter=new TenantRequestContext($this->reader());
        $ok=Request::create('https://'.$h.'/not-a-tenant-selector');
        self::assertTrue($adapter->forRequest($ok,$a)->tenantId->equals($a->tenantId));
        foreach (['X-Tenant-ID','X-Branch-ID','X-Organization-ID','X-Forwarded-Host','Forwarded','X-Original-Host'] as $header) {
            $q=Request::create('https://'.$h.'/');$q->headers->set($header,'other.example.test');
            $this->denies(fn()=>$adapter->forRequest($q,$a));
        }
        $q=Request::create('https://'.$h.'/?tenant_id=other');
        $this->denies(fn()=>$adapter->forRequest($q,$a));
        $q=Request::create('https://'.$h.'/','POST',['branch_id'=>'other']);
        $this->denies(fn()=>$adapter->forRequest($q,$a));
        $q=Request::create('https://'.$h.'/','POST',[],[],[],['CONTENT_TYPE'=>'application/json'],'{"tenantId":"other"}');
        $this->denies(fn()=>$adapter->forRequest($q,$a));
        $q=Request::create('https://'.$h.'/');$q->headers->set('host',[$h,'other.example.test']);
        $this->denies(fn()=>$adapter->forRequest($q,$a));
        $q=Request::create('https://'.$h.'/');$q->headers->remove('host');
        $this->denies(fn()=>$adapter->forRequest($q,$a));
        $q=Request::create('https://'.$h.'/');
        $q->setLaravelSession(app('session.store'));
        $q->session()->put('tenant_id',$a->tenantId->value);
        $q->session()->put('staff_id',$a->staffId->value);
        $this->denies(fn()=>$adapter->forRequest($q,null));
    }
}
