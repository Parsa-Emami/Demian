<?php
declare(strict_types=1);
namespace App\Infrastructure\Tenancy;

use App\Application\Tenancy\ContextDenied;
use App\Services\Arcade\AfterHoursFrameReplayVerifier;
use App\Services\Arcade\CafeCrittersReplayVerifier;
use App\Services\Arcade\CafeDriftReplayVerifier;
use App\Services\Arcade\CafeRouteReplayVerifier;
use App\Services\Arcade\CafeRushFrameReplayVerifier;
use App\Services\Arcade\CoffeeCrashReplayVerifier;
use DateTimeInterface;
use Domain\Arcade\WeeklyContent;

/** Deterministic proof contract, separate from all Legacy persistence and financial eligibility. */
final class NativeTurnRules
{
    public const GAMES=['after-hours','cafe-critters','cafe-drift','cafe-rush','coffee-crash','open-world'];
    public function describe(string $game,bool $gameplay,DateTimeInterface $at): array
    {
        if (!in_array($game,self::GAMES,true) || ($gameplay && !in_array($game,['after-hours','cafe-rush'],true))) throw new ContextDenied();
        $base=match($game) {
            'cafe-drift'=>CafeDriftReplayVerifier::VERSION,
            'cafe-critters'=>CafeCrittersReplayVerifier::VERSION,
            'coffee-crash'=>CoffeeCrashReplayVerifier::VERSION,
            'after-hours'=>$gameplay?AfterHoursFrameReplayVerifier::VERSION:CafeRouteReplayVerifier::VERSIONS[$game],
            'cafe-rush'=>$gameplay?CafeRushFrameReplayVerifier::VERSION:CafeRouteReplayVerifier::VERSIONS[$game],
            'open-world'=>CafeRouteReplayVerifier::VERSIONS[$game],
        };
        $version=$gameplay || in_array($game,['cafe-critters','coffee-crash','open-world'],true)
            ?WeeklyContent::effectiveVersion($game,$base,$at,config('demian-arcade.weekly_content_at')):$base;
        $frames=$game==='cafe-drift'||$gameplay;
        $maxTicks=match($game) {
            'cafe-drift'=>CafeDriftReplayVerifier::MAX_TICKS,
            'cafe-critters'=>CafeCrittersReplayVerifier::MAX_TICKS,
            'coffee-crash'=>CoffeeCrashReplayVerifier::MAX_TICKS,
            default=>app(CafeRouteReplayVerifier::class)->seconds($game)*60,
        };
        $maxProof=match($game) {
            'cafe-drift'=>CafeDriftReplayVerifier::MAX_FRAMES,
            'cafe-critters'=>CafeCrittersReplayVerifier::MAX_ACTIONS,
            'coffee-crash'=>CoffeeCrashReplayVerifier::MAX_ACTIONS,
            'after-hours'=>$gameplay?AfterHoursFrameReplayVerifier::MAX_TRANSITIONS:CafeRouteReplayVerifier::MAX_ACTIONS,
            'cafe-rush'=>$gameplay?CafeRushFrameReplayVerifier::MAX_TRANSITIONS:CafeRouteReplayVerifier::MAX_ACTIONS,
            'open-world'=>CafeRouteReplayVerifier::MAX_ACTIONS,
        };
        $week=$game!=='cafe-drift' && ($version===WeeklyContent::version($game) || ($game==='coffee-crash' && $version===WeeklyContent::coffeeScoreRules()['version']))?WeeklyContent::index($at):null;
        return ['game_id'=>$game,'gameplay'=>$gameplay,'rules_version'=>$version,'proof_kind'=>$frames?'frames':'actions','max_ticks'=>$maxTicks,'max_proof'=>$maxProof,'content_week'=>$week,'scope'=>isset(CafeRouteReplayVerifier::VERSIONS[$game])&&!$gameplay?'route-trial':'original-game'];
    }
    public function seed(array $d,DateTimeInterface $at): int
    {
        return match($d['rules_version']) {
            CafeDriftReplayVerifier::VERSION=>app(CafeDriftReplayVerifier::class)->seedAt($at),
            WeeklyContent::coffeeScoreRules()['version']=>WeeklyContent::coffeeScoreStage($d['content_week'])['seed'],
            WeeklyContent::version('coffee-crash')=>WeeklyContent::coffee($d['content_week'],1)['seed'],
            WeeklyContent::version('cafe-critters')=>$d['content_week']+1,
            default=>random_int(1,2147483647),
        };
    }
    /** Pin the verifier source and rule resources for the duration of a fixture run. */
    public function digest(array $d): string
    {
        $files=[];
        foreach (['app/Services/Arcade/*.php','src/Domain/Arcade/*.php','resources/game/*.json','resources/server/*.json'] as $pattern) {
            foreach (glob(base_path($pattern))?:[] as $path) {
                $digest=hash_file('sha256',$path);
                if (!is_string($digest)) throw new ContextDenied();
                $files[substr($path,strlen(base_path())+1)]=$digest;
            }
        }
        if ($files===[]) throw new ContextDenied();
        ksort($files);
        return hash('sha256',json_encode([$d,$files,hash_file('sha256',__FILE__),config('demian-arcade.weekly_content_at')],JSON_THROW_ON_ERROR));
    }
    public function canonical(array $d,array $proof): array
    {
        if (!array_is_list($proof) || count($proof)<1 || count($proof)>$d['max_proof']) throw new ContextDenied();
        $out=[];
        foreach ($proof as $entry) {
            if (!is_array($entry)) throw new ContextDenied();
            if ($d['proof_kind']==='frames') {
                // Match actual per-game recorder formats; movement axes may be floats.
                if (!array_is_list($entry)) throw new ContextDenied();
                if ($d['game_id']==='cafe-drift') {
                    if (count($entry)!==2 || !is_int($entry[0]) || !is_int($entry[1])) throw new ContextDenied();
                } else {
                    $after=$d['game_id']==='after-hours';
                    if (count($entry)!==($after?6:5) || !is_int($entry[0]) || !in_array($entry[3],[0,1],true) || !in_array($entry[4],[0,1],true)) throw new ContextDenied();
                    foreach ([1,2] as $i) if ((!is_int($entry[$i])&&!is_float($entry[$i])) || !is_finite((float)$entry[$i]) || abs($entry[$i])>1) throw new ContextDenied();
                    if ($after && $entry[5]!==null && !in_array($entry[5],['exit','counter','storage'],true)) throw new ContextDenied();
                }
            } else {
                $keys=match($d['game_id']) {
                    'cafe-critters'=>match($entry['kind']??null){'select'=>['field','kind','option','tick'],'invite','next'=>['kind','tick'],default=>throw new ContextDenied()},
                    'coffee-crash'=>match($entry['kind']??null){'swap'=>['a','b','kind','tick'],'undo'=>['kind','tick'],default=>throw new ContextDenied()},
                    default=>match($entry['kind']??null){'move'=>['kind','tick','x','z'],'checkpoint'=>['kind','target','tick'],default=>throw new ContextDenied()},
                };
                ksort($entry);
                if (array_keys($entry)!==$keys) throw new ContextDenied();
                foreach ($entry as $v) if ((!is_int($v)&&!is_float($v)&&!is_string($v)) || (is_string($v)&&strlen($v)>80) || (is_float($v)&&!is_finite($v))) throw new ContextDenied();
            }
            $out[]=$entry;
        }
        if (strlen(json_encode($out,JSON_THROW_ON_ERROR|JSON_PRESERVE_ZERO_FRACTION))>240000) throw new ContextDenied();
        return $out;
    }
    public function verify(array $d,int $seed,int $ticks,array $proof): array
    {
        if ($ticks<1 || $ticks>$d['max_ticks'] || $seed<1 || $seed>2147483647) throw new ContextDenied();
        $game=$d['game_id'];$version=$d['rules_version'];$week=$d['content_week'];$proof=$this->canonical($d,$proof);
        $result=match($game) {
            'cafe-drift'=>app(CafeDriftReplayVerifier::class)->verify($seed,$ticks,$proof),
            'cafe-critters'=>app(CafeCrittersReplayVerifier::class)->verify($seed,$ticks,$proof,$week),
            'coffee-crash'=>app(CoffeeCrashReplayVerifier::class)->verify($seed,$ticks,$proof,$version===WeeklyContent::coffeeScoreRules()['version']?WeeklyContent::coffeeScoreStage($week):($week===null?null:WeeklyContent::coffee($week,1))),
            'after-hours'=>$d['gameplay']?app(AfterHoursFrameReplayVerifier::class)->verify($seed,$ticks,$proof,week:$week):app(CafeRouteReplayVerifier::class)->verify($game,$seed,$ticks,$proof),
            'cafe-rush'=>$d['gameplay']?app(CafeRushFrameReplayVerifier::class)->verify($seed,$ticks,$proof,assisted:$week!==null,week:$week):app(CafeRouteReplayVerifier::class)->verify($game,$seed,$ticks,$proof),
            'open-world'=>app(CafeRouteReplayVerifier::class)->verify($game,$seed,$ticks,$proof,$week),
            default=>throw new ContextDenied(),
        };
        if (!is_int($result['score']??null) || $result['score']<0 || $result['score']>4294967295 || ($result['ticks']??null)!==$ticks || !is_int($result['passed']??null) || $result['passed']<0 || $result['passed']>4294967295) throw new ContextDenied();
        return $result;
    }
}
