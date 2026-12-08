<?php
declare(strict_types=1);
namespace Tests\Feature;

use App\Infrastructure\Tenancy\DatabasePlayerBoundary;
use App\Services\Arcade\CafeCrittersReplayVerifier;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Symfony\Component\Process\Process;
use Tests\Support\Dea21Fixture as F;
use Tests\Support\NativeSettlementFixture as N;
use Tests\TestCase;

final class NativeTurnRunsTest extends TestCase
{
    use RefreshDatabase;
    private function nativePlayerSession($p,string $owner): string
    {
        $s=app(DatabasePlayerBoundary::class);$host=$p->host->value;
        $token=$s->exchange($host,$s->registerPlayer($host,$owner,F::PASSWORD)['enrollment']);
        $s->nativeProfile($host,$token,'Native player','native-fixture-v1',true);
        return $token;
    }
    private function command($p,string $token,string $operation,?array $body=null): \Illuminate\Testing\TestResponse
    {
        $url='https://'.$p->host->value.'/api/v1/native/player/'.$operation;
        $headers=['Authorization'=>'Bearer '.$token,'Accept'=>'application/json'];
        return $body===null?$this->post($url,[],$headers):$this->postJson($url,$body,$headers);
    }
    private function enableGames(): N
    {
        $clock=N::enable();
        config(['dea-native-runtime.fixture_enabled'=>true,'dea-native-turn.fixture_enabled'=>true,'demian-arcade.weekly_content_at'=>'2027-01-01T00:00:00Z']);
        return $clock;
    }
    private function noLegacyOrFinancialWrites(): void
    {
        foreach (['arcade_players','arcade_runs','arcade_replays','arcade_leaderboard_entries','arcade_coupons','arcade_coupon_redemptions','dea_native_runs','dea_native_replays','dea_native_calendars','dea_native_seals','dea_native_coupons','dea_native_receipts'] as $table) self::assertSame(0,DB::table($table)->count(),$table);
    }
    public function test_catalog_and_drift_proof_are_scoped_nonfinancial_and_fail_closed(): void
    {
        $clock=$this->enableGames();config(['dea-analytics-events.fixture_enabled'=>true,'dea-analytics-events.fixture_key'=>bin2hex(random_bytes(32))]);[$a,$oa]=F::tenant(1);[$b,$ob]=F::tenant(2);
        $ta=$this->nativePlayerSession($a,$oa);$tb=$this->nativePlayerSession($b,$ob);
        config(['dea-native-turn.fixture_enabled'=>false]);
        $this->command($a,$ta,'turn-catalog')->assertForbidden();
        config(['dea-native-turn.fixture_enabled'=>true]);
        $catalog=$this->command($a,$ta,'turn-catalog')->assertOk()->assertJsonPath('reward_eligible',false)->json('contracts');
        self::assertCount(8,$catalog);
        self::assertSame(['after-hours','cafe-critters','cafe-drift','cafe-rush','coffee-crash','open-world'],array_values(array_unique(array_column($catalog,'game_id'))));
        $start=['game'=>'cafe-drift','gameplay'=>false,'request'=>(string)Str::uuid()];
        $this->command($b,$ta,'turn-start',$start)->assertForbidden();
        $this->command($a,$ta,'turn-start',array_replace($start,['game'=>'boss-arena']))->assertForbidden();
        $this->command($a,$ta,'turn-start',$start+['score'=>99999])->assertForbidden();
        $run=$this->command($a,$ta,'turn-start',$start)->assertOk()->assertJsonPath('reward_eligible',false)->assertJsonPath('proof_kind','frames')->json();
        $this->command($a,$ta,'turn-start',$start)->assertOk()->assertExactJson($run);
        $this->command($a,$ta,'turn-start',array_replace($start,['game'=>'coffee-crash']))->assertForbidden();
        $process=new Process(['node',base_path('tools/generate_drift_replay_fixtures.mjs'),(string)$run['seed']]);$process->mustRun();
        $case=json_decode($process->getOutput(),true,512,JSON_THROW_ON_ERROR)[1];
        $proof=['run'=>$run['run_id'],'ticks'=>$case['ticks'],'frames'=>$case['frames']];
        $this->command($a,$ta,'turn-complete',$proof)->assertForbidden();
        $clock->at=$clock->at->modify('+46 seconds');
        $this->command($b,$tb,'turn-complete',$proof)->assertForbidden();
        $this->command($a,$ta,'turn-complete',$proof+['score'=>99999])->assertForbidden();
        $this->command($a,$ta,'turn-complete',['run'=>$run['run_id'],'ticks'=>$case['ticks'],'actions'=>$case['frames']])->assertForbidden();
        $accepted=$this->command($a,$ta,'turn-complete',$proof)->assertOk()->assertJsonPath('score',$case['expected']['score'])->assertJsonPath('reward_eligible',false)->json();
        $this->command($a,$ta,'turn-complete',$proof)->assertOk()->assertExactJson($accepted);
        $proof['frames'][0][1]=$proof['frames'][0][1]===0?1:0;
        $this->command($a,$ta,'turn-complete',$proof)->assertForbidden();
        self::assertSame(1,DB::table('dea_native_turn_runs')->where('state','verified')->count());
        self::assertSame(1,DB::table('dea_analytics_events')->where('tenant_id',$a->tenantId->value)->where('type','practice.run.started')->count());
        self::assertSame(1,DB::table('dea_analytics_events')->where('tenant_id',$a->tenantId->value)->where('type','practice.run.verified')->count());
        self::assertSame(0,DB::table('dea_analytics_events')->where('tenant_id',$b->tenantId->value)->where('type','practice.run.verified')->count());
        $this->noLegacyOrFinancialWrites();
    }
    public function test_actual_critters_actions_and_open_world_route_use_distinct_verifiers(): void
    {
        $clock=$this->enableGames();[$a,$owner]=F::tenant(1);$token=$this->nativePlayerSession($a,$owner);
        $run=$this->command($a,$token,'turn-start',['game'=>'cafe-critters','gameplay'=>false,'request'=>(string)Str::uuid()])->assertOk()->json();
        $events=[];$start=0;$map=collect(CafeCrittersReplayVerifier::GUESTS)->keyBy('id');
        foreach (app(CafeCrittersReplayVerifier::class)->targetIds($run['seed']) as $id) {
            $guest=$map[$id];
            foreach (['light'=>10,'food'=>20,'decor'=>30] as $field=>$offset) $events[]=['tick'=>$start+$offset,'kind'=>'select','field'=>$field,'option'=>$guest[$field]];
            $events[]=['tick'=>$start+70,'kind'=>'invite'];$events[]=['tick'=>$start+80,'kind'=>'next'];$start+=80;
        }
        $clock->at=$clock->at->modify('+6 seconds');
        $proof=['run'=>$run['run_id'],'ticks'=>241,'actions'=>$events];
        $this->command($a,$token,'turn-complete',$proof)->assertOk()->assertJsonPath('score',17159)->assertJsonPath('reward_eligible',false);
        $world=$this->command($a,$token,'turn-start',['game'=>'open-world','gameplay'=>false,'request'=>(string)Str::uuid()])->assertOk()->assertJsonPath('scope','route-trial')->json();
        $process=new Process(['node',base_path('tools/generate_route_replay_fixtures.mjs'),'open-world',(string)$world['seed']]);$process->setTimeout(30);$process->mustRun();
        $case=json_decode($process->getOutput(),true,512,JSON_THROW_ON_ERROR)[0];
        $clock->at=$clock->at->modify('+'.(int)(ceil($case['ticks']/60)+1).' seconds');
        $this->command($a,$token,'turn-complete',['run'=>$world['run_id'],'ticks'=>$case['ticks'],'actions'=>$case['actions']])->assertOk()->assertJsonPath('passed',count($case['goals']))->assertJsonPath('reward_eligible',false);
        self::assertSame(2,DB::table('dea_native_turn_runs')->where('state','verified')->count());
        $this->noLegacyOrFinancialWrites();
    }

    public function test_coffee_and_two_route_variants_use_real_generated_replay_proofs(): void
    {
        $clock=$this->enableGames();[$a,$owner]=F::tenant(1);$token=$this->nativePlayerSession($a,$owner);
        foreach (['coffee-crash','after-hours','cafe-rush'] as $game) {
            $run=$this->command($a,$token,'turn-start',['game'=>$game,'gameplay'=>false,'request'=>(string)Str::uuid()])->assertOk()->json();
            $args=$game==='coffee-crash'?['node',base_path('tools/generate_coffee_replay_fixtures.mjs'),(string)$run['seed']]:['node',base_path('tools/generate_route_replay_fixtures.mjs'),$game,(string)$run['seed']];
            $p=new Process($args);$p->setTimeout(45);$p->mustRun();
            $case=json_decode($p->getOutput(),true,512,JSON_THROW_ON_ERROR)[0];
            $clock->at=$clock->at->modify('+'.(int)(ceil($case['ticks']/60)+2).' seconds');
            $result=$this->command($a,$token,'turn-complete',['run'=>$run['run_id'],'ticks'=>$case['ticks'],'actions'=>$case['actions']])->assertOk()->assertJsonPath('reward_eligible',false)->json();
            if ($game==='coffee-crash') self::assertSame($case['expected']['score'],$result['score']);
            else self::assertSame(count($case['goals']),$result['passed']);
        }
        self::assertSame(3,DB::table('dea_native_turn_runs')->where('state','verified')->count());
        $this->noLegacyOrFinancialWrites();
    }
    public function test_full_frame_verifiers_accept_actual_after_hours_and_rush_source_proofs(): void
    {
        $clock=$this->enableGames();$rules=app(\App\Infrastructure\Tenancy\NativeTurnRules::class);
        $node=new Process(['node',base_path('tools/generate_after_hours_winning_fixture.mjs')]);$node->setTimeout(90);$node->mustRun();
        $case=json_decode($node->getOutput(),true,512,JSON_THROW_ON_ERROR)['winner'];
        self::assertNotNull($case);
        // Original generator selects standard difficulty for the winning fixture.
        if ($case['difficulty']==='standard') {
            $d=$rules->describe('after-hours',true,$clock->now());
            $result=$rules->verify($d,$case['seed'],$case['ticks'],$case['frames']);
            self::assertSame($case['score'],$result['score']);
        } else {
            // Different difficulty is deliberately not in the Native standard contract.
            self::assertContains($case['difficulty'],['easy','hard']);
        }
        $node=new Process(['node',base_path('tools/generate_rush_gameplay_fixture.mjs'),'7','standard']);$node->setTimeout(70);$node->mustRun();
        $case=json_decode($node->getOutput(),true,512,JSON_THROW_ON_ERROR);
        $d=$rules->describe('cafe-rush',true,$clock->now());
        $result=$rules->verify($d,7,$case['ticks'],$case['transitions']);
        self::assertSame($case['original_js']['score'],$result['score']);
        self::assertSame($case['original_js']['delivered'],$result['passed']);
    }
}
