<?php
declare(strict_types=1);
namespace Tests\Feature;

use App\Application\Tenancy\ContextDenied;
use App\Application\Tenancy\DomainOwnershipObservation;
use App\Application\Tenancy\DomainTlsApproval;
use App\Application\Tenancy\HostName;
use App\Application\Tenancy\StaffSessionService;
use App\Http\Tenancy\TenantRequestContext;
use App\Infrastructure\Tenancy\DatabaseCustomDomains;
use Domain\Shared\Clock;
use Domain\Tenancy\Scope;
use DateTimeImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Tests\Support\Dea21Fixture as F;
use Tests\TestCase;

final class TenantCustomDomainsTest extends TestCase
{
    use RefreshDatabase;
    private function deny(callable $fn): void
    {
        try {$fn();self::fail('Invalid domain operation accepted.');} catch (\DomainException|\InvalidArgumentException) {}
    }
    private function clock(): object
    {
        $clock=new class implements Clock {
            public DateTimeImmutable $at;
            public function __construct() {$this->at=new DateTimeImmutable('2026-12-08T10:00:00Z');}
            public function now(): DateTimeImmutable {return $this->at;}
        };
        $this->app->instance(Clock::class,$clock);return $clock;
    }
    private function observe(string $host,string $value,DateTimeImmutable $at,int $ttl=60): DomainOwnershipObservation
    {
        return new DomainOwnershipObservation(new HostName($host),[$value],$ttl,$at);
    }
    private function approval(string $host,string $digest,DateTimeImmutable $at,string $profile='cpanel'): DomainTlsApproval
    {
        return new DomainTlsApproval(new HostName($host),$profile,$digest,str_repeat('c',64),$at,$at->modify('+30 days'));
    }
    public function test_claim_competition_dns_tls_reservation_and_permanent_revocation(): void
    {
        $clock=$this->clock();[$a,$oa]=F::tenant(1);[$b,$ob]=F::tenant(2);[, $cashier]=F::cashier($a,$oa,3,'checkout-1');
        $s=app(DatabaseCustomDomains::class);$p=Scope::platform();$host='games.customer.test';$ha=$a->host->value;$hb=$b->host->value;
        $this->deny(fn()=>$s->begin($ha,$oa,$host,0));
        config(['dea-domains.fixture_enabled'=>true]);
        foreach (['https://customer.test','customer.test:443','*.customer.test','127.0.0.1','customer.test.','foo.github.io','demiancafe.ir',$hb] as $invalid) $this->deny(fn()=>$s->begin($ha,$oa,$invalid,0));
        $this->deny(fn()=>$s->begin($ha,$ob,$host,0));$this->deny(fn()=>$s->begin($ha,$cashier,$host,0));
        $one=$s->begin($ha,$oa,strtoupper($host),0);$two=$s->begin($hb,$ob,$host,0);
        self::assertSame($host,$one['host']);self::assertSame('_demian-verify.'.$host,$one['record_name']);self::assertNotSame($one['record_value'],$two['record_value']);
        self::assertFalse(DB::table('dea_verified_hosts')->where('host',$host)->exists());
        self::assertNull($s->resolveFixture($p,$host));
        $this->deny(fn()=>$s->verifyDns(Scope::tenant($a->tenantId),$a->tenantId,1,$this->observe($host,$one['record_value'],$clock->at)));
        $this->deny(fn()=>$s->verifyDns($p,$a->tenantId,1,$this->observe($host,$two['record_value'],$clock->at)));
        $this->deny(fn()=>$s->verifyDns($p,$a->tenantId,1,$this->observe('foreign.customer.test',$one['record_value'],$clock->at)));
        $this->deny(fn()=>new DomainOwnershipObservation(new HostName($host),[$one['record_value'],$two['record_value']],60,$clock->at));
        $dns=$s->verifyDns($p,$a->tenantId,1,$this->observe($host,$one['record_value'],$clock->at));
        $other=$s->verifyDns($p,$b->tenantId,1,$this->observe($host,$two['record_value'],$clock->at));
        $this->deny(fn()=>$s->approveTls($p,$a->tenantId,2,$this->approval($host,$other['dns_digest'],$clock->at)));
        $ready=$s->approveTls($p,$a->tenantId,2,$this->approval($host,$dns['dns_digest'],$clock->at));
        self::assertSame('fixture_ready',$ready['state']);self::assertFalse($ready['production_authorized']);
        self::assertSame($a->tenantId->value,$s->resolveFixture($p,$host)['tenant_id']);
        $this->deny(fn()=>$s->approveTls($p,$b->tenantId,2,$this->approval($host,$other['dns_digest'],$clock->at)));
        $this->deny(fn()=>$s->begin($hb,$ob,$host,2));
        $this->deny(fn()=>app(StaffSessionService::class)->signIn($host,'fixture.dea21.owner1',F::PASSWORD,$a->ownerMembershipId));
        $mapping=DB::table('dea_verified_hosts')->where('host',$host)->first();self::assertSame($mapping->verified_at,$mapping->revoked_at);
        self::assertSame('revoked',$s->revoke($ha,$oa,$host,3)['state']);
        self::assertNull($s->resolveFixture($p,$host));$this->deny(fn()=>$s->begin($ha,$oa,$host,4));
        self::assertSame(1,DB::table('dea_verified_hosts')->where('host',$host)->count());
        self::assertStringNotContainsString($one['record_value'],json_encode(DB::table('dea_custom_domain_versions')->get(),JSON_THROW_ON_ERROR));
    }
    public function test_expired_proofs_refresh_and_tenant_revision_drift_fail_closed(): void
    {
        $clock=$this->clock();[$a,$owner]=F::tenant(1);$p=Scope::platform();$h=$a->host->value;$host='refresh.customer.test';
        config(['dea-domains.fixture_enabled'=>true]);$s=app(DatabaseCustomDomains::class);
        $first=$s->begin($h,$owner,$host,0);$at=$clock->at;
        $clock->at=$at->modify('+61 seconds');
        $this->deny(fn()=>$s->verifyDns($p,$a->tenantId,1,$this->observe($host,$first['record_value'],$at)));
        $this->deny(fn()=>$s->verifyDns($p,$a->tenantId,1,$this->observe($host,$first['record_value'],$clock->at->modify('+1 second'))));
        $dns=$s->verifyDns($p,$a->tenantId,1,$this->observe($host,$first['record_value'],$clock->at));
        $clock->at=$clock->at->modify('+60 seconds');
        $this->deny(fn()=>$s->approveTls($p,$a->tenantId,2,$this->approval($host,$dns['dns_digest'],$clock->at)));
        $second=$s->begin($h,$owner,$host,2);$this->deny(fn()=>$s->verifyDns($p,$a->tenantId,3,$this->observe($host,$first['record_value'],$clock->at)));
        $dns=$s->verifyDns($p,$a->tenantId,3,$this->observe($host,$second['record_value'],$clock->at));
        $s->approveTls($p,$a->tenantId,4,$this->approval($host,$dns['dns_digest'],$clock->at,'reverse-proxy'));
        self::assertNotNull($s->resolveFixture($p,$host));$clock->at=$clock->at->modify('+60 seconds');self::assertNull($s->resolveFixture($p,$host));
        $third=$s->begin($h,$owner,$host,5);$dns=$s->verifyDns($p,$a->tenantId,6,$this->observe($host,$third['record_value'],$clock->at));
        $s->approveTls($p,$a->tenantId,7,$this->approval($host,$dns['dns_digest'],$clock->at,'pages'));
        self::assertNotNull($s->resolveFixture($p,$host));
        DB::table('dea_tenants')->where('id',$a->tenantId->value)->increment('revision');
        self::assertNull($s->resolveFixture($p,$host));
        DB::table('dea_custom_domain_versions')->where('tenant_id',$a->tenantId->value)->where('host',$host)->where('revision',1)->update(['digest'=>str_repeat('0',64)]);
        $this->deny(fn()=>$s->resolveFixture($p,$host));
    }
    public function test_host_header_and_forwarded_selectors_fail_closed(): void
    {
        $ctx=app(TenantRequestContext::class);
        $request=Request::create('https://customer.test/');
        self::assertSame('customer.test',$ctx->validatedHost($request));
        foreach (['X-Forwarded-Host','Forwarded','X-Tenant-Id','X-Original-Host'] as $header) {
            $r=Request::create('https://customer.test/');$r->headers->set($header,'other.test');$this->deny(fn()=>$ctx->validatedHost($r));
        }
        $r=Request::create('https://customer.test/?tenant_id=foreign');$this->deny(fn()=>$ctx->validatedHost($r));
    }
}
