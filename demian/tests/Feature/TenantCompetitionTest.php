<?php
declare(strict_types=1);
namespace Tests\Feature;

use App\Application\Tenancy\ContextDenied;
use App\Infrastructure\Tenancy\DatabaseTenantCompetitions;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\Support\Dea21Fixture as F;
use Tests\Support\Dea23Fixture as C;
use Tests\TestCase;

final class TenantCompetitionTest extends TestCase
{
    use RefreshDatabase;
    private function denied(callable $call): void
    {
        try {$call();self::fail('Unauthorized competition operation succeeded.');}
        catch (ContextDenied) {}
    }
    public function test_calendar_and_verified_replay_isolation_and_best_rank(): void
    {
        [$a,$oa]=F::tenant(1);[$b,$ob]=F::tenant(2);
        [$m,$p]=C::player($a,1);[$m2,$p2]=C::player($a,2);[$foreign,$q]=C::player($b,3);
        $id=C::calendar($a,$oa);$id2=C::calendar($b,$ob);
        $s=app(DatabaseTenantCompetitions::class);$h=$a->host->value;$hb=$b->host->value;
        $r=C::run($p,100);$better=C::run($p,150);$other=C::run($p2,120);$outside=C::run($q,900);
        $s->importVerifiedRun($h,$oa,$id,$r);$s->importVerifiedRun($h,$oa,$id,$r);
        $s->importVerifiedRun($h,$oa,$id,$better);$s->importVerifiedRun($h,$oa,$id,$other);
        $this->denied(fn()=>$s->importVerifiedRun($h,$oa,$id,$outside));
        $this->denied(fn()=>$s->importVerifiedRun($h,$oa,$id,C::run($p,999,'different-rules')));
        $this->denied(fn()=>$s->importVerifiedRun($h,$oa,$id,C::run($p,999,'fixture-v1','started')));
        $this->denied(fn()=>$s->leaderboard($hb,$ob,$id));
        $s->importVerifiedRun($hb,$ob,$id2,$outside);
        self::assertSame([$m,$m2],array_column($s->leaderboard($h,$oa,$id),'membership_id'));
        self::assertSame([150,120],array_column($s->leaderboard($h,$oa,$id),'score'));
        self::assertSame([$foreign],array_column($s->leaderboard($hb,$ob,$id2),'membership_id'));
        self::assertSame(4,DB::table('dea_competition_scores')->count());
        $s->seal($h,$oa,$id);$s->seal($h,$oa,$id);
        $this->denied(fn()=>$s->importVerifiedRun($h,$oa,$id,C::run($p,500)));
        config(['demian-coupons.dea23_fixture_enabled'=>false]);
        $this->denied(fn()=>$s->leaderboard($h,$oa,$id));
    }
    public function test_budget_and_reward_idempotency_with_no_legacy_money_effect(): void
    {
        [$a,$oa]=F::tenant(1);[$winner,$p]=C::player($a,1);[$runnerUp,$q]=C::player($a,2);
        $id=C::calendar($a,$oa);$h=$a->host->value;$s=app(DatabaseTenantCompetitions::class);
        $s->importVerifiedRun($h,$oa,$id,C::run($p,200));$s->importVerifiedRun($h,$oa,$id,C::run($q,100));
        $key=(string)Str::uuid();
        $this->denied(fn()=>$s->reserve($h,$oa,$id,$winner,$key));
        $s->seal($h,$oa,$id);
        $this->denied(fn()=>$s->reserve($h,$oa,$id,$runnerUp,$key));
        self::assertSame(['amount_minor'=>1000,'currency'=>'IRR','replay'=>false],$s->reserve($h,$oa,$id,$winner,$key));
        self::assertTrue($s->reserve($h,$oa,$id,$winner,$key)['replay']);
        $this->denied(fn()=>$s->reserve($h,$oa,$id,$winner,(string)Str::uuid()));
        $this->denied(fn()=>$s->reserve($h,$oa,$id,$runnerUp,$key));
        self::assertSame(1000,(int)DB::table('dea_competitions')->where('id',$id)->value('reserved_minor'));
        self::assertSame(1,DB::table('dea_competition_reservations')->count());
        self::assertSame(1,DB::table('dea_authorization_audit')->where('permission','competition.reward.reserve')->count());
        self::assertSame(0,DB::table('arcade_coupons')->count());
    }

    public function test_seal_rejects_missing_verified_run_and_detects_snapshot_drift(): void
    {
        [$a,$oa]=F::tenant(1);[$member,$player]=C::player($a,1);
        $id=C::calendar($a,$oa);$h=$a->host->value;$s=app(DatabaseTenantCompetitions::class);
        $run=C::run($player,150);
        $this->denied(fn()=>$s->seal($h,$oa,$id));
        $s->importVerifiedRun($h,$oa,$id,$run);
        $s->seal($h,$oa,$id);
        self::assertMatchesRegularExpression('/\A[0-9a-f]{64}\z/D',DB::table('dea_competitions')->where('id',$id)->value('seal_digest'));
        DB::table('dea_competition_scores')->where('run_id',$run)->update(['score'=>151]);
        $this->denied(fn()=>$s->leaderboard($h,$oa,$id));
        $this->denied(fn()=>$s->reserve($h,$oa,$id,$member,(string)Str::uuid()));
        self::assertSame(0,DB::table('dea_competition_reservations')->count());
    }
}
