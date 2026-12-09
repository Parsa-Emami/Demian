<?php
declare(strict_types=1);
namespace Tests\Unit;

use App\Application\Analytics\ObservedCohorts;
use DateTimeImmutable;
use PHPUnit\Framework\TestCase;

final class ObservedCohortsTest extends TestCase
{
    private function row(string $subject,string $at,string $type='ranked.run.verified',?string $game='dino-run'): array
    {
        return ['subject'=>$subject,'occurred_at'=>new DateTimeImmutable($at),'type'=>$type,'game'=>$game];
    }

    public function test_daily_exact_returns_are_deduplicated_and_prior_observed_players_excluded(): void
    {
        $rows=[];
        for($i=0;$i<10;$i++){
            $id='p'.$i;
            $rows[]=$this->row($id,'2026-10-24T23:30:00Z');
            $rows[]=$this->row($id,'2026-10-25T01:30:00Z');
            if($i<5)foreach(['2026-10-26','2026-11-01','2026-11-08','2026-11-24'] as $day)$rows[]=$this->row($id,$day.'T12:00:00Z');
            if($i>=5)$rows[]=$this->row($id,'2026-10-27T12:00:00Z');
        }
        $rows[]=$this->row('old','2026-09-01T12:00:00Z');
        $rows[]=$this->row('old','2026-10-25T12:00:00Z');
        $rows[]=$this->row('small','2026-10-26T12:00:00Z');
        $end=new DateTimeImmutable('2026-12-01T00:00:00Z');
        $matrix=ObservedCohorts::summarize($rows,$end,'Europe/London',90,'day','first-play');
        self::assertCount(90,$matrix);
        $byDay=array_column($matrix,null,'period_start');
        self::assertSame(10,$byDay['2026-10-25']['members']);
        foreach(['d1','d7','d14','d30'] as $h)self::assertSame(['status'=>'observed','eligible'=>10,'returned'=>5,'percent'=>50.0],$byDay['2026-10-25']['retention'][$h]);
        self::assertNull($byDay['2026-10-26']['members']);
        self::assertSame($byDay['2026-10-26']['retention'],$byDay['2026-10-28']['retention']);
        $short=ObservedCohorts::summarize($rows,$end,'Europe/London',7,'day','first-play');
        foreach($short as $bucket)self::assertNull($bucket['members']);
    }

    public function test_monthly_uses_each_anchor_and_conservative_maturity_not_period_start(): void
    {
        $rows=[];
        for($i=0;$i<10;$i++){
            $id='m'.$i;$date=$i%2===0?'2026-02-01':'2026-02-28';
            $rows[]=$this->row($id,$date.'T12:00:00Z');
            if($i<5)$rows[]=$this->row($id,($i%2===0?'2026-02-02':'2026-03-01').'T12:00:00Z');
        }
        $end=new DateTimeImmutable('2026-03-05T00:00:00Z');
        $matrix=ObservedCohorts::summarize($rows,$end,'UTC',90,'month','first-play');
        $byMonth=array_column($matrix,null,'period_start');
        self::assertSame(10,$byMonth['2026-02-01']['members']);
        self::assertSame(50.0,$byMonth['2026-02-01']['retention']['d1']['percent']);
        self::assertSame('immature',$byMonth['2026-02-01']['retention']['d7']['status']);
        self::assertTrue($byMonth['2026-03-01']['partial_period']);
        self::assertSame('2026-03-05',$byMonth['2026-03-01']['until_exclusive_local']);
    }

    public function test_week_clipping_profile_and_game_specific_anchors(): void
    {
        $rows=[];
        for($i=0;$i<10;$i++){
            $id='w'.$i;
            $rows[]=$this->row($id,'2026-12-02T12:00:00Z','player.profiled',null);
            $rows[]=$this->row($id,'2026-12-03T12:00:00Z','practice.run.verified','cafe-drift');
            if($i<5)$rows[]=$this->row($id,'2026-12-04T12:00:00Z','practice.run.verified','cafe-drift');
            else $rows[]=$this->row($id,'2026-12-04T12:00:00Z');
        }
        $end=new DateTimeImmutable('2026-12-09T00:00:00Z');
        $week=ObservedCohorts::summarize($rows,$end,'UTC',7,'week','first-play','cafe-drift');
        self::assertCount(2,$week);
        self::assertSame('2026-11-30',$week[0]['period_start']);self::assertSame('2026-12-02',$week[0]['from_local']);self::assertTrue($week[0]['partial_period']);
        self::assertSame(50.0,$week[0]['retention']['d1']['percent']);
        self::assertSame('immature',$week[0]['retention']['d7']['status']);
        $profile=ObservedCohorts::summarize($rows,$end,'UTC',7,'day','profile');
        self::assertSame(10,$profile[0]['members']);self::assertSame('suppressed',$profile[0]['retention']['d1']['status']);
        self::assertNull($profile[0]['retention']['d1']['percent']);
        $this->expectException(\InvalidArgumentException::class);
        ObservedCohorts::summarize($rows,$end,'UTC',7,'day','profile','cafe-drift');
    }
}
