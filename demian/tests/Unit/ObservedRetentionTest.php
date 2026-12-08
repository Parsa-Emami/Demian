<?php
declare(strict_types=1);
namespace Tests\Unit;

use App\Application\Analytics\ObservedRetention;
use DateTimeImmutable;
use PHPUnit\Framework\TestCase;

final class ObservedRetentionTest extends TestCase
{
    private function row(string $subject,string $at,string $type='ranked.run.verified',?string $game='dino-run'): array
    {
        return ['subject'=>$subject,'occurred_at'=>new DateTimeImmutable($at),'type'=>$type,'game'=>$game];
    }

    public function test_exact_mature_horizons_and_distinct_activity(): void
    {
        $rows=[];
        for($i=0;$i<10;$i++){
            $id='p'.$i;
            $rows[]=$this->row($id,'2026-10-25T00:10:00Z','player.profiled',null);
            $rows[]=$this->row($id,'2026-10-25T00:30:00Z');
            $rows[]=$this->row($id,'2026-10-25T01:30:00Z');
            if($i<5)foreach(['2026-10-26','2026-11-01','2026-11-08','2026-11-24'] as $day)$rows[]=$this->row($id,$day.'T12:00:00Z');
            if($i>=5)$rows[]=$this->row($id,'2026-10-27T12:00:00Z','practice.run.verified','cafe-drift');
        }
        for($i=0;$i<5;$i++)$rows[]=$this->row('immature'.$i,'2026-11-30T12:00:00Z');
        $report=ObservedRetention::summarize($rows,new DateTimeImmutable('2026-12-01T00:00:00Z'),'Europe/London',90);
        foreach(['d1','d7','d14','d30'] as $h)self::assertSame(['eligible'=>10,'returned'=>5,'percent'=>50.0,'suppressed'=>false],$report['retention'][$h]);
        self::assertSame(15,$report['active_players']);self::assertSame(5,$report['dau']);self::assertSame(10,$report['wau']);self::assertSame(10,$report['mau']);
        self::assertSame(10,$report['repeat_engagement']['returned']);
        self::assertNull($report['activation_within_7_calendar_days']['percent']);
        self::assertSame(['cafe-drift','dino-run'],array_column($report['games'],'game_id'));
        $short=ObservedRetention::summarize($rows,new DateTimeImmutable('2026-12-01T00:00:00Z'),'Europe/London',7);
        self::assertSame(10,$short['active_players']);self::assertSame(5,$short['returning_engagement']['returned']);
        self::assertNull($short['retention']['d1']['percent']);
    }

    public function test_local_midnight_and_activation_order_and_small_cells(): void
    {
        $rows=[];
        for($i=0;$i<10;$i++){
            $id='s'.$i;
            $rows[]=$this->row($id,'2026-06-01T23:30:00Z','player.profiled',null);
            $rows[]=$this->row($id,$i<5?'2026-06-01T23:45:00Z':'2026-06-01T23:15:00Z');
            if($i<5)$rows[]=$this->row($id,'2026-06-02T23:15:00Z');
        }
        $rows[]=$this->row('tiny','2026-06-03T12:00:00Z','practice.run.verified','coffee-crash');
        $r=ObservedRetention::summarize($rows,new DateTimeImmutable('2026-06-10T23:00:00Z'),'Europe/London',30);
        self::assertSame(50.0,$r['activation_within_7_calendar_days']['percent']);
        self::assertSame(50.0,$r['retention']['d1']['percent']);
        self::assertSame(['dino-run'],array_column($r['games'],'game_id'));
        self::assertNull($r['dau']);
        self::assertTrue($r['retention']['d30']['suppressed']);
    }
}
