<?php
declare(strict_types=1);
namespace Tests\Support;

use App\Infrastructure\Tenancy\DatabasePlayerBoundary;
use App\Infrastructure\Tenancy\DatabaseTenantCompetitions;
use App\Services\Arcade\RunnerReplayVerifier;
use Domain\Arcade\WeeklyContent;
use Domain\Shared\Clock;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

final class NativeSettlementFixture implements Clock
{
    public \DateTimeImmutable $at;
    public function __construct(){ $this->at=new \DateTimeImmutable('2026-12-07T12:00:00Z'); }
    public function now(): \DateTimeImmutable{return $this->at;}
    public static function enable(): self
    {
        config(['dea-player-boundary.fixture_enabled'=>true,'dea-native-plane.fixture_enabled'=>true,'dea-native-settlement.fixture_enabled'=>true,'dea-legacy-boundary.enabled'=>true,'dea-legacy-boundary.hosts'=>['legacy.example.test'],'demian-coupons.dea23_fixture_enabled'=>true]);
        $clock=new self();app()->instance(Clock::class,$clock);return $clock;
    }
    public function seed($p,string $owner,int $budget=1000,?string $calendar=null): array
    {
        $service=app(DatabasePlayerBoundary::class);$host=$p->host->value;
        $player=$service->registerPlayer($host,$owner,Dea21Fixture::PASSWORD);
        $token=$service->exchange($host,$player['enrollment']);
        $service->nativeProfile($host,$token,'Native player','native-fixture-v1',true);
        $verifier=app(RunnerReplayVerifier::class);$version=$verifier->versionAt($this->at);
        $end=$this->at->modify('+1 hour');$calendar??=(string)Str::uuid();
        $existing=\Illuminate\Support\Facades\DB::table('dea_competitions')->where(['tenant_id'=>$p->tenantId->value,'id'=>$calendar])->first();
        if ($existing) $end=\App\Infrastructure\Tenancy\TenantRows::parseTimestamp($existing->ends_at);
        else app(DatabaseTenantCompetitions::class)->create($host,$owner,$calendar,'dino-run',$version,$this->at->modify('-1 hour'),$end,'IRR',$budget,1000);
        $run=$service->nativeStart($host,$token,$calendar,(string)Str::uuid(),'darya',420);
        $transitions=[['tick'=>0,'mask'=>1]];
        $week=$version===WeeklyContent::version('dino-run')?WeeklyContent::index($this->at):null;
        $lo=1;$hi=$verifier->rules()['maxTicks'];$result=null;$ticks=0;
        while ($lo<=$hi) {
            $ticks=intdiv($lo+$hi,2);
            try {$result=$verifier->verify($run['seed'],420,$ticks,$transitions,$week,'darya');break;}
            catch (ValidationException $e) {
                $message=$e->errors()['replay'][0]??'';
                if ($message==='Replay ends before game over.') $lo=$ticks+1;
                elseif ($message==='Replay continues after game over.') $hi=$ticks-1;
                else throw $e;
            }
        }
        if ($result===null) throw new \RuntimeException('Terminal replay fixture not found.');
        $this->at=$this->at->modify('+'.(int)ceil($ticks/60).' seconds');
        $service->nativeComplete($host,$token,$run['run_id'],$ticks,$transitions);
        return ['calendar'=>$calendar,'run'=>$run['run_id'],'member'=>$player['membership_id'],'score'=>$result['score'],'end'=>$end];
    }
}
