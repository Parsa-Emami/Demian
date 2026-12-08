<?php
declare(strict_types=1);
namespace App\Application\Analytics;

use DateTimeImmutable;
use DateTimeZone;
use InvalidArgumentException;

final class ObservedCohorts
{
    public const PERIODS=['day','week','month'];
    public const BASES=['first-play','profile'];
    public const HORIZONS=[1,7,14,30];

    private static function date(string $value): DateTimeImmutable
    {
        return new DateTimeImmutable($value,new DateTimeZone('UTC'));
    }

    private static function shift(string $value,int $days): string
    {
        return self::date($value)->modify(sprintf('%+d days',$days))->format('Y-m-d');
    }

    private static function periodStart(string $day,string $period): string
    {
        $date=self::date($day);
        return match($period) {
            'day'=>$day,
            'week'=>$date->modify('monday this week')->format('Y-m-d'),
            'month'=>$date->format('Y-m-01'),
        };
    }

    private static function periodEnd(string $start,string $period): string
    {
        return self::date($start)->modify(match($period){'day'=>'+1 day','week'=>'+7 days','month'=>'+1 month'})->format('Y-m-d');
    }

    public static function summarize(array $rows,DateTimeImmutable $until,string $timezone,int $days,string $period,string $basis,?string $game=null): array
    {
        if (!in_array($days,[7,30,90],true) || !in_array($period,self::PERIODS,true) || !in_array($basis,self::BASES,true) || ($basis==='profile' && $game!==null)) throw new InvalidArgumentException('Invalid cohort dimensions.');
        $zone=new DateTimeZone($timezone);$end=$until->setTimezone($zone)->format('Y-m-d');$start=self::shift($end,-$days);
        $profiles=[];$activity=[];
        foreach ($rows as $row) {
            $day=$row['occurred_at']->setTimezone($zone)->format('Y-m-d');
            if ($day>=$end) continue;
            $subject=$row['subject'];
            if ($row['type']==='player.profiled') {
                if (!isset($profiles[$subject]) || $day<$profiles[$subject]) $profiles[$subject]=$day;
            } elseif (in_array($row['type'],['ranked.run.verified','practice.run.verified'],true) && ($game===null || $row['game']===$game)) {
                $activity[$subject][$day]=true;
            }
        }
        $anchors=$profiles;
        if ($basis==='first-play') {
            $anchors=[];
            foreach ($activity as $subject=>$dates) $anchors[$subject]=min(array_keys($dates));
        }
        $buckets=[];
        for ($cursor=self::periodStart($start,$period);$cursor<$end;$cursor=self::periodEnd($cursor,$period)) {
            $next=self::periodEnd($cursor,$period);
            $buckets[$cursor]=['from'=>max($cursor,$start),'until'=>min($next,$end),'partial_period'=>$cursor<$start || $next>$end,'members'=>[]];
        }
        foreach ($anchors as $subject=>$day) {
            if ($day<$start || $day>=$end) continue;
            $bucket=self::periodStart($day,$period);
            $buckets[$bucket]['members'][$subject]=$day;
        }
        $matrix=[];
        foreach ($buckets as $label=>$bucket) {
            $size=count($bucket['members']);$visible=$size>=ObservedRetention::MIN_GROUP;
            $cells=[];$lastPossible=self::shift($bucket['until'],-1);
            foreach (self::HORIZONS as $horizon) {
                $cell=['status'=>'suppressed','eligible'=>null,'returned'=>null,'percent'=>null];
                if (self::shift($lastPossible,$horizon)>=$end) $cell['status']='immature';
                elseif ($visible) {
                    $returned=0;
                    foreach ($bucket['members'] as $subject=>$anchor) if (isset($activity[$subject][self::shift($anchor,$horizon)])) $returned++;
                    if ($returned>=ObservedRetention::MIN_GROUP && $size-$returned>=ObservedRetention::MIN_GROUP) {
                        $cell=['status'=>'observed','eligible'=>$size,'returned'=>$returned,'percent'=>round(100*$returned/$size,2)];
                    }
                }
                $cells['d'.$horizon]=$cell;
            }
            $matrix[]=['period_start'=>$label,'from_local'=>$bucket['from'],'until_exclusive_local'=>$bucket['until'],'partial_period'=>$bucket['partial_period'],'members'=>$visible?$size:null,'retention'=>$cells];
        }
        return $matrix;
    }
}
