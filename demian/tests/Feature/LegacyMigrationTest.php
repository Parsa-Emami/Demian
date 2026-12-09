<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Application\Tenancy\LegacyMigrationApproval;
use App\Infrastructure\Tenancy\DatabaseLegacyMigration;
use App\Infrastructure\Tenancy\LegacySourceInventory;
use DateTimeImmutable;
use Domain\Shared\Clock;
use Domain\Tenancy\OrganizationName;
use Domain\Tenancy\Scope;
use Domain\Tenancy\Tenant;
use Domain\Tenancy\TenantConcurrencyConflict;
use Domain\Tenancy\TenantId;
use Domain\Tenancy\TenantRepository;
use Domain\Tenancy\TenantState;
use DomainException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use RuntimeException;
use Tests\TestCase;

final class LegacyMigrationTest extends TestCase
{
    use RefreshDatabase;

    private function at(): DateTimeImmutable { return new DateTimeImmutable('2026-12-07T12:00:00Z'); }
    private function secret(): string { return str_repeat('fixture-key-',4); }
    private function target(int $n=1): Tenant
    {
        $clock=$this->createStub(Clock::class);$clock->method('now')->willReturn($this->at());$this->app->instance(Clock::class,$clock);
        $r=app(TenantRepository::class);$p=Scope::platform();
        $t=Tenant::register($p,new TenantId('12345678-1234-4abc-8def-123456789ab'.$n),new OrganizationName('Legacy '.$n),$this->at());
        $r->insert($p,$t);$a=$t->transition($p,TenantState::Active,$this->at());$r->replace($p,$a,1);
        $s=$a->transition($p,TenantState::Suspended,$this->at());$r->replace($p,$s,2);return $s;
    }
    private function approval(Tenant $t,array $snapshot): LegacyMigrationApproval
    {
        return new LegacyMigrationApproval($t->snapshot()->id,$t->snapshot()->revision,$snapshot['digest'],str_repeat('a',64),str_repeat('b',64),$this->at());
    }
    private function seedCosts(): void
    {
        DB::table('arcade_referral_costs')->insert([['month'=>'2026-10','spend_irr'=>100,'updated_at'=>'2026-12-07 10:00:00'],['month'=>'2026-11','spend_irr'=>200,'updated_at'=>'2026-12-07 10:00:00']]);
    }
    private function rejects(callable $fn,string $type=TenantConcurrencyConflict::class): void
    {
        try { $fn(); } catch (DomainException|RuntimeException $e) { self::assertInstanceOf($type,$e);return; }
        self::fail('Unsafe migration operation accepted.');
    }
    private function finish(DatabaseLegacyMigration $service,LegacyMigrationApproval $approval): void
    {
        foreach (LegacySourceInventory::TABLES as $table) {
            while (!$service->batch(Scope::platform(),$approval,$table,2,$this->secret())) {}
        }
    }

    public function test_inventory_covers_registry_and_dry_run_is_read_only(): void
    {
        $this->seedCosts();$p=Scope::platform();$m=app(DatabaseLegacyMigration::class);
        $registry=json_decode(file_get_contents(base_path('docs/enterprise-architecture/table-ownership.json')),true,512,JSON_THROW_ON_ERROR);
        self::assertSame(array_keys(array_filter($registry['tables'],fn($r)=>$r['scope']==='tenant-migration-review')),LegacySourceInventory::TABLES);
        $a=$m->dryRun($p,$this->secret());$b=$m->dryRun($p,$this->secret());
        self::assertSame($a,$b);
        self::assertSame(64,count($a['tables']));
        self::assertSame(2,$a['tables']['arcade_referral_costs']['count']);
        self::assertSame('300',$a['tables']['arcade_referral_costs']['money']['spend_irr:IRR']);
        self::assertSame(0,DB::table('dea_legacy_migrations')->count());
        self::assertSame(0,DB::table('dea_legacy_row_ownership')->count());
        self::assertSame('18446744073709551616',LegacySourceInventory::add('18446744073709551615','1'));
        $this->rejects(fn()=>$m->dryRun(Scope::tenant(new TenantId('12345678-1234-4abc-8def-123456789ab1')),$this->secret()),DomainException::class);
    }

    public function test_resumable_batches_reconcile_without_modifying_legacy_rows(): void
    {
        $this->seedCosts();$t=$this->target();$p=Scope::platform();$m=app(DatabaseLegacyMigration::class);
        $before=$m->dryRun($p,$this->secret());$a=$this->approval($t,$before);
        $m->prepare($p,$a,$this->secret());$m->prepare($p,$a,$this->secret());
        self::assertFalse($m->batch($p,$a,'arcade_referral_costs',1,$this->secret()));
        self::assertSame(1,DB::table('dea_legacy_row_ownership')->where('source_table','arcade_referral_costs')->count());
        $this->rejects(fn()=>$m->reconcile($p,$a,$this->secret()));
        $this->finish(app(DatabaseLegacyMigration::class),$a);
        self::assertSame($before,$m->reconcile($p,$a,$this->secret()));
        self::assertSame($before,$m->reconcile($p,$a,$this->secret()));
        self::assertSame('reconciled',DB::table('dea_legacy_migrations')->value('state'));
        self::assertSame(array_sum(array_column($before['tables'],'count')),DB::table('dea_legacy_row_ownership')->count());
        self::assertSame(300,(int)DB::table('arcade_referral_costs')->sum('spend_irr'));
        self::assertSame('suspended',DB::table('dea_tenants')->value('state'));
    }

    public function test_mutation_mid_batch_rolls_back_checkpoint_and_can_recover(): void
    {
        $this->seedCosts();$t=$this->target();$p=Scope::platform();$m=app(DatabaseLegacyMigration::class);$a=$this->approval($t,$m->dryRun($p,$this->secret()));
        $m->prepare($p,$a,$this->secret());
        DB::table('arcade_referral_costs')->where('month','2026-11')->update(['spend_irr'=>201]);
        $this->rejects(fn()=>$m->batch($p,$a,'arcade_referral_costs',3,$this->secret()));
        self::assertSame(0,DB::table('dea_legacy_row_ownership')->count());
        self::assertSame(0,(int)DB::table('dea_legacy_checkpoints')->where('source_table','arcade_referral_costs')->value('mapped_count'));
        DB::table('arcade_referral_costs')->where('month','2026-11')->update(['spend_irr'=>200]);
        self::assertTrue($m->batch($p,$a,'arcade_referral_costs',3,$this->secret()));
        $this->finish($m,$a);
        DB::table('arcade_referral_costs')->where('month','2026-10')->update(['spend_irr'=>101]);
        DB::table('arcade_referral_costs')->where('month','2026-11')->update(['spend_irr'=>199]);
        $this->rejects(fn()=>$m->reconcile($p,$a,$this->secret()));
        self::assertSame('pending',DB::table('dea_legacy_migrations')->value('state'));
    }

    public function test_wrong_snapshot_approval_target_and_table_are_rejected(): void
    {
        $t=$this->target();$other=$this->target(2);$p=Scope::platform();$m=app(DatabaseLegacyMigration::class);$snapshot=$m->dryRun($p,$this->secret());$a=$this->approval($t,$snapshot);
        $wrong=new LegacyMigrationApproval($t->snapshot()->id,3,str_repeat('c',64),str_repeat('a',64),str_repeat('b',64),$this->at());
        $this->rejects(fn()=>$m->prepare($p,$wrong,$this->secret()));
        $m->prepare($p,$a,$this->secret());
        $this->rejects(fn()=>$m->prepare($p,$this->approval($other,$snapshot),$this->secret()));
        $this->rejects(fn()=>$m->batch($p,$a,'users',2,$this->secret()));
        $this->rejects(fn()=>$m->batch($p,$a,'arcade_players',501,$this->secret()));
        $this->rejects(fn()=>$m->batch(Scope::tenant($t->snapshot()->id),$a,'arcade_players',2,$this->secret()),DomainException::class);
    }

    public function test_missing_or_changed_mapping_blocks_reconciliation(): void
    {
        $this->seedCosts();$t=$this->target();$p=Scope::platform();$m=app(DatabaseLegacyMigration::class);$a=$this->approval($t,$m->dryRun($p,$this->secret()));
        $m->prepare($p,$a,$this->secret());$this->finish($m,$a);
        DB::table('dea_legacy_row_ownership')->where('source_table','arcade_referral_costs')->update(['row_digest'=>str_repeat('f',64)]);
        $this->rejects(fn()=>$m->reconcile($p,$a,$this->secret()));
        self::assertSame('pending',DB::table('dea_legacy_migrations')->value('state'));
    }

    public function test_wrong_fingerprint_key_cannot_poison_a_checkpoint(): void
    {
        $this->seedCosts();$t=$this->target();$p=Scope::platform();$m=app(DatabaseLegacyMigration::class);$a=$this->approval($t,$m->dryRun($p,$this->secret()));
        $m->prepare($p,$a,$this->secret());
        $wrong=str_repeat('different-fixture-key',3);
        $this->rejects(fn()=>$m->prepare($p,$a,$wrong));
        $this->rejects(fn()=>$m->batch($p,$a,'arcade_referral_costs',1,$wrong));
        self::assertSame(0,DB::table('dea_legacy_row_ownership')->count());
        self::assertFalse($m->batch($p,$a,'arcade_referral_costs',1,$this->secret()));
        $this->finish($m,$a);
        $this->rejects(fn()=>$m->reconcile($p,$a,$wrong));
        self::assertSame($a->snapshotDigest,$m->reconcile($p,$a,$this->secret())['digest']);
    }

    public function test_real_legacy_coupon_redemption_leaderboard_and_accounts_remain_unchanged(): void
    {
        $at='2026-11-15 10:00:00';
        $player='62345678-1234-4abc-8def-123456789ab1';
        $run='72345678-1234-4abc-8def-123456789ab1';
        DB::table('arcade_players')->insert(['id'=>$player,'display_name'=>'Private Fixture','token_hash'=>str_repeat('a',64),'created_at'=>$at,'updated_at'=>$at]);
        DB::table('arcade_cashier_staff')->insert(['username'=>'fixture-cashier','display_name'=>'Fixture Staff','password_hash'=>password_hash('Fixture-only-passphrase',PASSWORD_BCRYPT),'branch_id'=>'fixture-branch','role'=>'cashier','is_active'=>true,'session_version'=>1,'created_at'=>$at,'updated_at'=>$at]);
        DB::table('arcade_runs')->insert(['id'=>$run,'player_id'=>$player,'request_id'=>'82345678-1234-4abc-8def-123456789ab1','game_id'=>'dino-run','rules_version'=>'fixture','character_slug'=>'darya','seed'=>1,'track_width'=>420,'score'=>100,'status'=>'verified','started_at'=>$at,'expires_at'=>'2026-11-15 11:00:00','completed_at'=>$at,'created_at'=>$at,'updated_at'=>$at]);
        DB::table('arcade_leaderboard_entries')->insert(['player_id'=>$player,'run_id'=>$run,'game_id'=>'dino-run','rules_version'=>'fixture','period_key'=>'weekly:tehran:2026-11-14','score'=>100,'achieved_at'=>$at]);
        foreach (['IRR'=>10000,'USD'=>100] as $currency=>$amount) {
            $coupon=DB::table('arcade_coupons')->insertGetId(['player_id'=>$player,'winner_id'=>null,'code_hash'=>hash('sha256','fixture-'.$currency),'code_ciphertext'=>'fixture','policy_version'=>'fixture','discount_percent'=>10,'currency'=>$currency,'min_order_minor'=>100,'max_discount_minor'=>10000,'status'=>'redeemed','issued_at'=>$at,'expires_at'=>'2026-12-01 10:00:00','redeemed_at'=>$at,'created_at'=>$at,'updated_at'=>$at]);
            DB::table('arcade_coupon_redemptions')->insert(['coupon_id'=>$coupon,'reservation_id'=>null,'order_hash'=>hash('sha256','order-'.$currency),'currency'=>$currency,'channel'=>'in_cafe','subtotal_minor'=>$amount,'discount_minor'=>intdiv($amount,10),'redeemed_at'=>$at]);
        }
        $t=$this->target();$p=Scope::platform();$m=app(DatabaseLegacyMigration::class);$before=$m->dryRun($p,$this->secret());$a=$this->approval($t,$before);
        $m->prepare($p,$a,$this->secret());$this->finish($m,$a);
        self::assertSame($before,$m->reconcile($p,$a,$this->secret()));
        self::assertSame('10000',$before['tables']['arcade_coupon_redemptions']['money']['subtotal_minor:IRR']);
        self::assertSame('100',$before['tables']['arcade_coupon_redemptions']['money']['subtotal_minor:USD']);
        self::assertSame('1000',$before['tables']['arcade_coupon_redemptions']['money']['discount_minor:IRR']);
        self::assertSame('10',$before['tables']['arcade_coupon_redemptions']['money']['discount_minor:USD']);
        foreach (['arcade_players','arcade_cashier_staff','arcade_leaderboard_entries','arcade_runs'] as $table) self::assertSame(1,DB::table('dea_legacy_row_ownership')->where('source_table',$table)->count());
        self::assertSame(2,DB::table('dea_legacy_row_ownership')->where('source_table','arcade_coupon_redemptions')->count());
        self::assertSame(0,DB::table('dea_identities')->count());
        self::assertSame(0,DB::table('dea_player_memberships')->count());
        self::assertStringNotContainsString('Private Fixture',json_encode($before));
        self::assertStringNotContainsString($player,json_encode($before));
    }
}
