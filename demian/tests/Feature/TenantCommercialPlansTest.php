<?php
declare(strict_types=1);
namespace Tests\Feature;

use App\Infrastructure\Tenancy\DatabaseCommercialPlans;
use App\Infrastructure\Tenancy\DatabaseSubscriptions;
use Domain\Tenancy\Scope;
use DomainException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\Support\Dea21Fixture as F;
use Tests\TestCase;

final class TenantCommercialPlansTest extends TestCase
{
    use RefreshDatabase;
    private function denied(callable $fn): void
    {
        try {$fn();self::fail('Invalid commercial command succeeded.');} catch (DomainException) {}
    }

    public function test_publication_assignment_history_and_retirement(): void
    {
        [$a,$oa]=F::tenant(1);[$b,$ob]=F::tenant(2);
        $p=Scope::platform();$ta=$a->tenantId;$tb=$b->tenantId;
        $sa=Scope::tenant($ta);$sb=Scope::tenant($tb);
        $s=app(DatabaseCommercialPlans::class);$sub=app(DatabaseSubscriptions::class);
        $this->denied(fn()=>$s->publish($p,'starter',0,'EUR',1000,'month'));
        config(['demian-subscriptions.fixture_enabled'=>true,'demian-subscriptions.plans_fixture_enabled'=>true]);
        $this->denied(fn()=>$s->publish($sa,'starter',0,'EUR',1000,'month'));
        $this->denied(fn()=>$s->publish($p,'starter',0,'ZZZ',1000,'month'));
        $v1=$s->publish($p,'starter',0,'EUR',1000,'month');
        $request=(string)Str::uuid();
        $this->denied(fn()=>$s->assign($p,$ta,$request,'starter',1,0,1));
        foreach ([$ta,$tb] as $t) $sub->execute($p,$t,(string)Str::uuid(),'start_trial',0);
        $one=$s->assign($p,$ta,$request,'starter',1,0,1);
        self::assertSame($one,$s->assign($p,$ta,$request,'starter',1,0,1));
        self::assertSame($v1,$one['terms']);
        $this->denied(fn()=>$s->read($sb,$ta));
        self::assertNull($s->read($sb,$tb));
        $v2=$s->publish($p,'starter',1,'EUR',1500,'month');
        $this->denied(fn()=>$s->publish($p,'starter',1,'EUR',1700,'month'));
        $this->denied(fn()=>$s->publish($p,'starter',2,'USD',1700,'month'));
        $this->denied(fn()=>$s->publish($p,'starter',2,'EUR',1700,'year'));
        $this->denied(fn()=>$s->assign($p,$tb,(string)Str::uuid(),'starter',1,0,1));
        $this->denied(fn()=>$s->assign($p,$ta,$request,'starter',2,1,1));
        self::assertSame(1000,$s->read($sa,$ta)['terms']['price_minor']);
        $two=$s->assign($p,$ta,(string)Str::uuid(),'starter',2,1,1);
        self::assertSame($v2,$two['terms']);
        self::assertSame($v1,$s->historicalTerms($p,'starter',1));
        self::assertSame($one,$s->read($sa,$ta,1));
        self::assertSame($one,$s->assign($p,$ta,$request,'starter',1,0,1));
        $s->assign($p,$tb,$request,'starter',2,0,1);
        $s->retire($p,'starter',2);
        $this->denied(fn()=>$s->publish($p,'starter',2,'EUR',2000,'month'));
        $this->denied(fn()=>$s->assign($p,$ta,(string)Str::uuid(),'starter',2,2,1));
        self::assertSame($two,$s->read($sa,$ta));
        self::assertSame(3,DB::table('dea_commercial_plan_audit')->count());
        self::assertSame(2,DB::table('dea_commercial_plan_versions')->count());
        self::assertSame(3,DB::table('dea_tenant_plan_assignments')->count());
        self::assertSame(0,DB::table('arcade_coupons')->count());
        self::assertSame(0,DB::table('dea_competition_reservations')->count());
        self::assertSame(0,DB::table('dea_provisioning')->where('financial_enabled',true)->count());
    }

    public function test_stale_subscription_and_corrupted_plan_terms_fail_closed(): void
    {
        [$a,$oa]=F::tenant(1);$p=Scope::platform();$t=$a->tenantId;
        config(['demian-subscriptions.fixture_enabled'=>true,'demian-subscriptions.plans_fixture_enabled'=>true]);
        $s=app(DatabaseCommercialPlans::class);$sub=app(DatabaseSubscriptions::class);
        $s->publish($p,'starter',0,'JPY',1000,'year');
        $sub->execute($p,$t,(string)Str::uuid(),'start_trial',0);
        $one=$s->assign($p,$t,(string)Str::uuid(),'starter',1,0,1);
        $sub->execute($p,$t,(string)Str::uuid(),'suspend',1);
        $this->denied(fn()=>$s->assign($p,$t,(string)Str::uuid(),'starter',1,1,1));
        $this->denied(fn()=>$s->assign($p,$t,(string)Str::uuid(),'starter',1,1,2));
        DB::table('dea_commercial_plan_versions')->where('code','starter')->where('version',1)->update(['price_minor'=>1]);
        $this->denied(fn()=>$s->read(Scope::tenant($t),$t));
        $this->denied(fn()=>$s->historicalTerms($p,'starter',1));
        self::assertSame(1,DB::table('dea_tenant_plan_assignments')->count());
    }

    public function test_assignment_denies_subscription_projection_without_receipt(): void
    {
        [$a,$owner]=F::tenant(1);$p=Scope::platform();$t=$a->tenantId;
        config(['demian-subscriptions.fixture_enabled'=>true,'demian-subscriptions.plans_fixture_enabled'=>true]);
        $s=app(DatabaseCommercialPlans::class);
        app(DatabaseSubscriptions::class)->execute($p,$t,(string)Str::uuid(),'start_trial',0);
        $s->publish($p,'starter',0,'EUR',1000,'month');
        $until=\App\Infrastructure\Tenancy\TenantRows::stamp(app(\Domain\Shared\Clock::class)->now()->modify('+30 days'));
        DB::table('dea_subscriptions')->where('tenant_id',$t->value)->update(['state'=>'active','revision'=>2,'period_ends_at'=>$until]);
        $this->denied(fn()=>$s->assign($p,$t,(string)Str::uuid(),'starter',1,0,2));
        self::assertSame(0,DB::table('dea_tenant_plan_assignments')->where('tenant_id',$t->value)->count());
    }
}
