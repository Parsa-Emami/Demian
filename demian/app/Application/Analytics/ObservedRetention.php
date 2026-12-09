<?php
declare(strict_types=1);
namespace App\Application\Analytics;

use DateTimeImmutable;
use DateTimeZone;

final class ObservedRetention
{
    public const MIN_GROUP=5;
    public const HORIZONS=[1,7,14,30];

    private static function shift(string $day,int $days): string
    {
        return (new DateTimeImmutable($day,new DateTimeZone('UTC')))->modify(sprintf('%+d days',$days))->format('Y-m-d');
    }

    private static function countMetric(int $count): ?int
    {
        return $count>=self::MIN_GROUP?$count:null;
    }

    private static function ratio(int $eligible,int $returned): array
    {
        if ($eligible<self::MIN_GROUP || $returned<self::MIN_GROUP || $eligible-$returned<self::MIN_GROUP) return ['eligible'=>null,'returned'=>null,'percent'=>null,'suppressed'=>true];
        return ['eligible'=>$eligible,'returned'=>$returned,'percent'=>round(100*$returned/$eligible,2),'suppressed'=>false];
    }

    public static function summarize(array $rows,DateTimeImmutable $until,string $timezone,int $days): array
    {
        if (!in_array($days,[7,30,90],true)) throw new \InvalidArgumentException('Invalid analytics window.');
        $zone=new DateTimeZone($timezone);$end=$until->setTimezone($zone)->format('Y-m-d');
        $start=self::shift($end,-$days);
        $activity=[];$profiles=[];$games=[];$latestOnDay=[];
        foreach ($rows as $r) {
            $day=$r['occurred_at']->setTimezone($zone)->format('Y-m-d');
            if ($day>=$end) continue;
            $subject=$r['subject'];
            if ($r['type']==='player.profiled') {
                if (!isset($profiles[$subject]) || $r['occurred_at']<$profiles[$subject]) $profiles[$subject]=$r['occurred_at'];
                continue;
            }
            if (!in_array($r['type'],['ranked.run.verified','practice.run.verified'],true)) continue;
            $activity[$subject][$day]=true;
            if (!isset($latestOnDay[$subject][$day]) || $r['occurred_at']>$latestOnDay[$subject][$day]) $latestOnDay[$subject][$day]=$r['occurred_at'];
            $games[$r['game']][$subject][$day]=true;
        }
        $metrics=self::activity($activity,$start,$end);
        $eligible=0;$activated=0;
        foreach ($profiles as $subject=>$joinedAt) {
            $joined=$joinedAt->setTimezone($zone)->format('Y-m-d');$target=self::shift($joined,6);
            if ($joined<$start || $target>=$end) continue;
            $eligible++;
            foreach (array_keys($activity[$subject]??[]) as $day) if ($day>=$joined && $day<=$target && $latestOnDay[$subject][$day]>=$joinedAt) {$activated++;break;}
        }
        $byGame=[];ksort($games);
        foreach ($games as $game=>$observed) {
            $group=self::activity($observed,$start,$end);
            if ($group['active_players']!==null) $byGame[]=['game_id'=>$game]+$group;
        }
        return $metrics+['activation_within_7_calendar_days'=>self::ratio($eligible,$activated),'games'=>$byGame];
    }

    private static function activity(array $activity,string $start,string $end): array
    {
        $active=0;$repeat=0;$returning=0;$daily=[1=>0,7=>0,30=>0];$totals=[];
        foreach (self::HORIZONS as $h) $totals[$h]=[0,0];
        foreach ($activity as $days) {
            $dates=array_keys($days);sort($dates);$first=$dates[0];
            $inWindow=array_values(array_filter($dates,static fn($day)=>$day>=$start && $day<$end));
            if ($inWindow!==[]) {
                $active++;if(count($inWindow)>=2)$repeat++;if($first<$start)$returning++;
            }
            foreach ($daily as $n=>$_) {
                $from=self::shift($end,-$n);
                foreach ($dates as $date) if($date>=$from && $date<$end){$daily[$n]++;break;}
            }
            if ($first<$start) continue;
            foreach (self::HORIZONS as $h) {
                $target=self::shift($first,$h);
                if ($target>=$end) continue;
                $totals[$h][0]++;if(isset($days[$target]))$totals[$h][1]++;
            }
        }
        $retention=[];
        foreach ($totals as $h=>[$eligible,$returned]) $retention['d'.$h]=self::ratio($eligible,$returned);
        return ['active_players'=>self::countMetric($active),'dau'=>self::countMetric($daily[1]),'wau'=>self::countMetric($daily[7]),'mau'=>self::countMetric($daily[30]),
            'repeat_engagement'=>self::ratio($active,$repeat),'returning_engagement'=>self::ratio($active,$returning),'retention'=>$retention];
    }
}
