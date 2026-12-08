<?php
declare(strict_types=1);
namespace Tests\Unit;

use App\Application\Analytics\ObservedCampaignPerformance;
use PHPUnit\Framework\TestCase;

final class ObservedCampaignPerformanceTest extends TestCase
{
    private function row(string $id,string $period,string $currency='IRR',bool $mature=true,int $gross=12500): array
    {
        $members=array_map(static fn($i)=>'p'.$i,range(1,10));
        return ['competition'=>$id,'period'=>$period,'currency'=>$currency,'mature'=>$mature,'budget_minor'=>20000,'issued_minor'=>10000,'issued'=>10,'redeemed'=>5,'expired'=>$mature?5:0,'outstanding'=>$mature?0:5,'verified_runs'=>12,'participants'=>$members,'redeemers'=>array_slice($members,0,5),'gross_minor'=>$gross,'discount_minor'=>5000];
    }

    public function test_mature_comparison_excludes_immature_campaigns_and_separates_currencies(): void
    {
        $r=ObservedCampaignPerformance::summarize([
            $this->row('a','previous'),$this->row('b','current','IRR',true,17500),
            $this->row('c','current','IRR',false,50000),$this->row('d','current','EUR'),
        ]);
        self::assertSame(['EUR','IRR'],array_column($r,'currency'));
        $irr=$r[1];self::assertSame(2,$irr['current']['campaigns']);self::assertSame(1,$irr['current']['mature_campaigns']);
        self::assertSame(10,$irr['current']['redeemed']);self::assertSame(5,$irr['current']['outstanding']);
        self::assertSame(10,$irr['current']['participating_members']);self::assertSame(5,$irr['current']['redeeming_members']);
        self::assertSame(24,$irr['current']['verified_runs']);self::assertSame(50.0,$irr['current']['budget_utilization_percent']);
        self::assertSame(50.0,$irr['mature_current']['redemption_percent']);
        self::assertSame(12500,$irr['mature_current']['net_receipt_minor']);self::assertSame(7500,$irr['mature_previous']['net_receipt_minor']);
        self::assertSame(5000,$irr['comparison']['mature_net_receipt_change_minor']);self::assertSame(66.67,$irr['comparison']['mature_net_receipt_change_percent']);
        self::assertNull($irr['comparison']['causal_uplift_minor']);self::assertNull($irr['comparison']['roi_percent']);
        self::assertNull($r[0]['comparison']['mature_net_receipt_change_minor']);
        self::assertStringNotContainsString('p1',json_encode($r,JSON_THROW_ON_ERROR));
    }

    public function test_small_group_and_zero_baseline_and_bad_evidence(): void
    {
        $small=array_replace($this->row('s','current'),['issued'=>1,'redeemed'=>1,'expired'=>0,'issued_minor'=>1000,'discount_minor'=>1000,'gross_minor'=>2000,'participants'=>['x'],'redeemers'=>['x'],'verified_runs'=>1]);
        $r=ObservedCampaignPerformance::summarize([$small])[0];
        self::assertSame(1,$r['current']['redeemed']);self::assertNull($r['current']['participating_members']);
        self::assertNull($r['current']['net_receipt_minor']);self::assertNull($r['current']['redemption_percent']);
        $zero=ObservedCampaignPerformance::summarize([$this->row('a','previous','IRR',true,5000),$this->row('b','current')])[0];
        self::assertSame(7500,$zero['comparison']['mature_net_receipt_change_minor']);self::assertNull($zero['comparison']['mature_net_receipt_change_percent']);
        $base=$this->row('a','current');
        foreach([[$base,$base],[array_replace($base,['expired'=>4])],[array_replace($base,['issued_minor'=>20001])],[array_replace($base,['redeemers'=>['other']])]] as $bad){
            try {ObservedCampaignPerformance::summarize($bad);self::fail('Invalid evidence accepted.');}
            catch(\DomainException $e){self::assertNotSame('',$e->getMessage());}
        }
    }
}
