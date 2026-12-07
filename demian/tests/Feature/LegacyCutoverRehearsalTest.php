<?php
declare(strict_types=1);
namespace Tests\Feature;

use App\Application\Tenancy\ContextDenied;
use App\Application\Tenancy\LegacyCutoverManifest;
use App\Infrastructure\Tenancy\DatabaseLegacyMigration;
use App\Infrastructure\Tenancy\LegacyCutoverRehearsal;
use App\Infrastructure\Tenancy\LegacySourceInventory;
use Domain\Shared\Clock;
use Domain\Tenancy\OrganizationName;
use Domain\Tenancy\Scope;
use Domain\Tenancy\Tenant;
use Domain\Tenancy\TenantId;
use Domain\Tenancy\TenantRepository;
use Domain\Tenancy\TenantState;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

final class LegacyCutoverRehearsalTest extends TestCase
{
    use RefreshDatabase;
    private function key(): string {return str_repeat('fixture-key-',4);}
    private function target(int $n=1): Tenant
    {
        $at=new \DateTimeImmutable('2026-12-07T12:00:00Z');
        $clock=$this->createStub(Clock::class);$clock->method('now')->willReturn($at);$this->app->instance(Clock::class,$clock);
        $r=app(TenantRepository::class);$p=Scope::platform();
        $t=Tenant::register($p,new TenantId('12345678-1234-4abc-8def-123456789ab'.$n),new OrganizationName('Legacy '.$n),$at);
        $r->insert($p,$t);$a=$t->transition($p,TenantState::Active,$at);$r->replace($p,$a,1);
        $s=$a->transition($p,TenantState::Suspended,$at);$r->replace($p,$s,2);return $s;
    }
    private function seedLegacyCosts(): void
    {
        DB::table('arcade_referral_costs')->insert([['month'=>'2026-10','spend_irr'=>100,'updated_at'=>'2026-12-07 10:00:00'],['month'=>'2026-11','spend_irr'=>200,'updated_at'=>'2026-12-07 10:00:00']]);
    }
    private function manifest(Tenant $t,?callable $change=null): LegacyCutoverManifest
    {
        $snapshot=app(DatabaseLegacyMigration::class)->dryRun(Scope::platform(),$this->key());$d=[];
        foreach ($snapshot['tables'] as $name=>$v) $d[$name]=['tenant_id'=>$t->snapshot()->id->value,'count'=>$v['count'],'chain'=>$v['chain'],'evidence'=>str_repeat('a',64),'disposition'=>'preserve_source_and_index'];
        if ($change) $d=$change($d);
        return new LegacyCutoverManifest($t->snapshot()->id,$t->snapshot()->revision,$snapshot['digest'],str_repeat('a',64),str_repeat('b',64),str_repeat('c',64),str_repeat('d',64),$d);
    }
    private function deny(callable $fn,string $expected=\App\Application\Tenancy\ContextDenied::class): void
    {
        try {$fn();self::fail('Unsafe cutover accepted.');} catch (\DomainException|\InvalidArgumentException|\Domain\Tenancy\TenantConcurrencyConflict $e) {self::assertInstanceOf($expected,$e);}
    }
    public function test_dry_run_and_resumable_index_reconciliation_preserve_source(): void
    {
        $this->seedLegacyCosts();$t=$this->target();$p=Scope::platform();$m=$this->manifest($t);$s=app(LegacyCutoverRehearsal::class);$key=$this->key();
        $this->deny(fn()=>$s->dryRun($p,$m,$key));
        config(['dea-cutover.rehearsal_enabled'=>true]);
        $dry=$s->dryRun($p,$m,$key);
        self::assertSame(64,$dry['table_count']);self::assertFalse($dry['production_authorized']);
        self::assertSame(0,DB::table('dea_cutover_rehearsals')->count());
        $s->prepare($p,$m,$key);$s->prepare($p,$m,$key);
        self::assertFalse($s->batch($p,$m,'arcade_referral_costs',1,$key));
        $this->deny(fn()=>$s->reconcile($p,$m,$key),\Domain\Tenancy\TenantConcurrencyConflict::class);
        self::assertSame(1,DB::table('dea_legacy_row_ownership')->where('source_table','arcade_referral_costs')->count());
        $s=app(LegacyCutoverRehearsal::class);
        foreach (LegacySourceInventory::TABLES as $table) while (!$s->batch($p,$m,$table,2,$key)) {}
        $a=$s->reconcile($p,$m,$key);self::assertSame($a,$s->reconcile($p,$m,$key));
        self::assertFalse($a['cutover_ready']);
        self::assertSame('reconciled',DB::table('dea_cutover_rehearsals')->value('state'));
        self::assertSame(300,(int)DB::table('arcade_referral_costs')->sum('spend_irr'));
        self::assertSame('suspended',DB::table('dea_tenants')->where('id',$t->snapshot()->id->value)->value('state'));
        $this->deny(fn()=>$s->abort($p,$m,$key));
    }
    public function test_missing_foreign_and_changed_declarations_fail_before_mapping(): void
    {
        $this->seedLegacyCosts();$t=$this->target();$p=Scope::platform();$key=$this->key();config(['dea-cutover.rehearsal_enabled'=>true]);$s=app(LegacyCutoverRehearsal::class);
        $bad=$this->manifest($t,function($d){unset($d['arcade_players']);return $d;});
        $this->deny(fn()=>$s->prepare($p,$bad,$key));
        $this->deny(fn()=>$this->manifest($t,function($d){$d['arcade_players']['tenant_id']='12345678-1234-4abc-8def-123456789ab2';return $d;}),\InvalidArgumentException::class);
        $m=$this->manifest($t);$s->prepare($p,$m,$key);
        $this->deny(fn()=>$s->batch($p,$m,'arcade_referral_costs',1,str_repeat('wrong-key',4)));
        DB::table('arcade_referral_costs')->where('month','2026-11')->update(['spend_irr'=>201]);
        $this->deny(fn()=>$s->batch($p,$m,'arcade_referral_costs',1,$key));
        self::assertSame('dry_run_passed',DB::table('dea_cutover_rehearsals')->value('state'));
        self::assertSame(0,DB::table('dea_legacy_row_ownership')->count());
        $s->abort($p,$m,$key);$s->abort($p,$m,$key);
        self::assertSame('aborted',DB::table('dea_cutover_rehearsals')->value('state'));
        $this->deny(fn()=>$s->batch($p,$m,'arcade_referral_costs',1,$key));
        self::assertSame(201,(int)DB::table('arcade_referral_costs')->where('month','2026-11')->value('spend_irr'));
    }

    public function test_partial_abort_preserves_checkpoint_and_blocks_other_tenant_claim(): void
    {
        $this->seedLegacyCosts();$t=$this->target();$other=$this->target(2);$p=Scope::platform();$key=$this->key();
        config(['dea-cutover.rehearsal_enabled'=>true]);$s=app(LegacyCutoverRehearsal::class);$m=$this->manifest($t);
        $s->prepare($p,$m,$key);
        $this->deny(fn()=>$s->prepare($p,$this->manifest($other),$key));
        self::assertFalse($s->batch($p,$m,'arcade_referral_costs',1,$key));
        $s->abort($p,$m,$key);
        $this->deny(fn()=>$s->batch($p,$m,'arcade_referral_costs',1,$key));
        $this->deny(fn()=>$s->reconcile($p,$m,$key));
        self::assertSame('aborted',DB::table('dea_cutover_rehearsals')->value('state'));
        self::assertSame(1,DB::table('dea_legacy_row_ownership')->where('source_table','arcade_referral_costs')->count());
        self::assertSame(300,(int)DB::table('arcade_referral_costs')->sum('spend_irr'));
    }
}
