<?php
declare(strict_types=1);
namespace Tests\Feature;

use App\Infrastructure\Tenancy\DatabasePlayerBoundary;
use App\Infrastructure\Tenancy\DatabaseTenantCompetitions;
use App\Services\Arcade\RunnerReplayVerifier;
use Domain\Arcade\WeeklyContent;
use Domain\Shared\Clock;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Tests\Support\Dea21Fixture as F;
use Tests\TestCase;

final class NativePlayerPlaneTest extends TestCase
{
    use RefreshDatabase;
    private function enable(): void
    {
        config(['dea-player-boundary.fixture_enabled'=>true,'dea-native-plane.fixture_enabled'=>true,'dea-legacy-boundary.enabled'=>true,'dea-legacy-boundary.hosts'=>['legacy.example.test'],'demian-coupons.dea23_fixture_enabled'=>true]);
    }
    private function player($p,string $owner): string
    {
        $s=app(DatabasePlayerBoundary::class);$h=$p->host->value;
        return $s->exchange($h,$s->registerPlayer($h,$owner,F::PASSWORD)['enrollment']);
    }
    private function postNative($p,string $operation,string $token,array $body): \Illuminate\Testing\TestResponse
    {
        return $this->postJson('https://'.$p->host->value.'/_dea-closure02b/player/'.$operation,$body,['Authorization'=>'Bearer '.$token]);
    }
    public function test_native_run_requires_profile_and_verified_terminal_replay(): void
    {
        $clock=new class implements Clock {
            public \DateTimeImmutable $at;
            public function __construct(){ $this->at=new \DateTimeImmutable('2026-12-07T12:00:00Z'); }
            public function now(): \DateTimeImmutable{return $this->at;}
        };
        $this->app->instance(Clock::class,$clock);
        [$a,$oa]=F::tenant(1);[$b,$ob]=F::tenant(2);$this->enable();
        $ta=$this->player($a,$oa);$tb=$this->player($b,$ob);
        $verifier=app(RunnerReplayVerifier::class);$version=$verifier->versionAt($clock->now());
        $calendar=(string)Str::uuid();
        foreach ([[$a,$oa],[$b,$ob]] as [$p,$owner]) app(DatabaseTenantCompetitions::class)->create($p->host->value,$owner,$calendar,'dino-run',$version,$clock->at->modify('-1 hour'),$clock->at->modify('+1 day'),'IRR',1000,1000);
        $request=['competition'=>$calendar,'request'=>(string)Str::uuid(),'character'=>'darya','width'=>420];
        $this->postNative($a,'start',$ta,$request)->assertForbidden();
        $profile=['display_name'=>'Native player','policy'=>'native-fixture-v1','accepted'=>true];
        $this->postNative($a,'profile',$ta,$profile)->assertOk();
        $this->postNative($b,'profile',$tb,$profile)->assertOk();
        $this->postNative($a,'start',$tb,$request)->assertForbidden();
        $start=$this->postNative($a,'start',$ta,$request)->assertOk()->json();
        $this->postNative($a,'start',$ta,$request)->assertOk()->assertExactJson($start);
        $this->postNative($a,'start',$ta,array_replace($request,['width'=>500]))->assertForbidden();
        $foreign=$this->postNative($b,'start',$tb,$request)->assertOk()->json();
        self::assertNotSame($start['run_id'],$foreign['run_id']);
        $transitions=[['tick'=>0,'mask'=>1]];
        $this->postNative($b,'complete',$tb,['run'=>$start['run_id'],'ticks'=>1,'transitions'=>$transitions])->assertForbidden();
        $this->postNative($a,'complete',$ta,['run'=>$start['run_id'],'ticks'=>1,'transitions'=>$transitions,'score'=>99999])->assertForbidden();
        // Locate the exact terminal tick using the existing verifier, not a mock score.
        $low=1;$high=$verifier->rules()['maxTicks'];$result=null;$ticks=0;
        $week=$version===WeeklyContent::version('dino-run')?WeeklyContent::index($clock->at):null;
        while ($low<=$high) {
            $ticks=intdiv($low+$high,2);
            try {$result=$verifier->verify($start['seed'],420,$ticks,$transitions,$week,'darya');break;}
            catch (ValidationException $e) {
                $message=$e->errors()['replay'][0]??'';
                if ($message==='Replay ends before game over.') $low=$ticks+1;
                elseif ($message==='Replay continues after game over.') $high=$ticks-1;
                else throw $e;
            }
        }
        self::assertNotNull($result);
        $clock->at=$clock->at->modify('+'.(int)ceil($ticks/60).' seconds');
        $complete=['run'=>$start['run_id'],'ticks'=>$ticks,'transitions'=>$transitions];
        $expected=['run_id'=>$start['run_id'],'status'=>'verified','score'=>$result['score'],'ticks'=>$ticks,'passed'=>$result['passed']];
        $this->postNative($a,'complete',$ta,$complete)->assertOk()->assertExactJson($expected);
        $this->postNative($a,'complete',$ta,$complete)->assertOk()->assertExactJson($expected);
        self::assertSame(1,DB::table('dea_native_replays')->count());
        DB::table('dea_native_runs')->where('tenant_id',$a->tenantId->value)->where('id',$start['run_id'])->increment('score');
        $this->postNative($a,'complete',$ta,$complete)->assertForbidden();
        foreach (['arcade_players','arcade_runs','arcade_replays','arcade_coupons','dea_competition_scores','dea_competition_reservations'] as $table) self::assertSame(0,DB::table($table)->count(),$table);
    }
    public function test_recovery_capability_is_host_bound_single_use_and_rotates_sessions(): void
    {
        [$a,$oa]=F::tenant(1);[$b,$ob]=F::tenant(2);$this->enable();
        $ta=$this->player($a,$oa);$tb=$this->player($b,$ob);
        $profile=['display_name'=>'Native player','policy'=>'native-fixture-v1','accepted'=>true];
        $this->postNative($a,'profile',$ta,$profile)->assertOk();
        $s=app(DatabasePlayerBoundary::class);
        $code=$s->nativeRecoveryCode($a->host->value,$ta);
        $post=function($p,$token){return $this->post('https://'.$p->host->value.'/_dea-closure02b/player/recover',[],['Authorization'=>'Bearer '.$token,'Accept'=>'application/json']);};
        $post($b,$code)->assertForbidden();
        $fresh=$post($a,$code)->assertOk()->assertHeaderMissing('Set-Cookie')->json('token');
        $post($a,$code)->assertForbidden();
        $this->postNative($a,'profile',$ta,$profile)->assertForbidden();
        $this->postNative($a,'profile',$fresh,$profile)->assertOk();
        self::assertSame(1,DB::table('dea_native_recovery')->where('token_digest',hash('sha256',$code))->whereNotNull('closed_at')->count());
        self::assertSame(0,DB::table('dea_native_recovery')->where('token_digest',$code)->count());
        config(['dea-native-plane.fixture_enabled'=>false]);
        $this->postNative($a,'profile',$fresh,$profile)->assertForbidden();
    }
}
