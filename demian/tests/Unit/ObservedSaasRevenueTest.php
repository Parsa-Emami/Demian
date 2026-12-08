<?php
declare(strict_types=1);
namespace Tests\Unit;

use App\Application\Analytics\ObservedSaasRevenue;
use PHPUnit\Framework\TestCase;

final class ObservedSaasRevenueTest extends TestCase
{
    public function test_sources_are_separate_and_annual_prices_are_normalized_once(): void
    {
        $accounts=[];
        for($i=0;$i<3;$i++){
            $accounts[]=['account'=>'account-'.$i,'state'=>'active','plan'=>['currency'=>'EUR','price_minor'=>$i===0?1001:1000,'interval'=>$i===0?'year':'month'],
                'previous'=>['EUR'=>array_replace(ObservedSaasRevenue::emptyPeriod(),['usage_charge_minor'=>100,'journal_count'=>1,'invoice_net_minor'=>100,'invoice_tax_minor'=>20,'invoice_total_minor'=>120,'invoice_count'=>1])],
                'current'=>['EUR'=>array_replace(ObservedSaasRevenue::emptyPeriod(),['usage_reversal_minor'=>100,'journal_count'=>1,'credit_net_minor'=>100,'credit_tax_minor'=>20,'credit_total_minor'=>120,'credit_count'=>1])]];
        }
        $accounts[]=['account'=>'private-usd','state'=>'active','plan'=>['currency'=>'USD','price_minor'=>500,'interval'=>'month'],'current'=>[],'previous'=>[]];
        $report=ObservedSaasRevenue::summarize($accounts);
        self::assertSame(4,$report['account_states']['active']);self::assertCount(1,$report['currencies']);
        $r=$report['currencies'][0];self::assertSame('EUR',$r['currency']);
        self::assertSame(25001,$r['contracted_annualized_plan_minor']);self::assertSame(2083,$r['contracted_monthly_equivalent_minor']);self::assertSame(694,$r['contracted_monthly_equivalent_per_priced_account_minor']);
        self::assertSame(300,$r['previous']['net_posted_usage_minor']);self::assertSame(-300,$r['current']['net_posted_usage_minor']);
        self::assertSame(-300,$r['current']['net_invoiced_ex_tax_minor']);self::assertSame(-360,$r['current']['net_document_total_minor']);
        self::assertSame(-600,$r['comparison']['net_posted_usage_change_minor']);self::assertSame(-200.0,$r['comparison']['net_posted_usage_change_percent']);
        self::assertNull($r['mrr_minor']);self::assertNull($r['arr_minor']);self::assertNull($r['arpa_minor']);
        self::assertStringNotContainsString('account-0',json_encode($report,JSON_THROW_ON_ERROR));
    }

    public function test_suppression_and_invalid_evidence(): void
    {
        $a=['account'=>'a','state'=>'trial','plan'=>['currency'=>'EUR','price_minor'=>1000,'interval'=>'month'],'current'=>[],'previous'=>[]];
        self::assertSame(['account_states'=>null,'currencies'=>[]],ObservedSaasRevenue::summarize([$a]));
        $active=array_replace($a,['state'=>'active']);
        $b=array_replace($active,['account'=>'b']);$c=array_replace($active,['account'=>'c']);
        $c['current']['EUR']=array_replace(ObservedSaasRevenue::emptyPeriod(),['usage_charge_minor'=>100,'journal_count'=>1]);
        $r=ObservedSaasRevenue::summarize([$active,$b,$c])['currencies'][0];
        self::assertSame(3000,$r['contracted_monthly_equivalent_minor']);self::assertNull($r['current']['net_posted_usage_minor']);self::assertNull($r['comparison']['net_posted_usage_change_percent']);
        $bad=$c;$bad['current']['EUR']['invoice_total_minor']=10;
        foreach([[$a,$a],[$bad],[array_replace($active,['plan'=>null])]] as $rows){
            try {ObservedSaasRevenue::summarize($rows);self::fail('Invalid evidence accepted.');}
            catch(\DomainException $e){self::assertNotSame('',$e->getMessage());}
        }
    }
}
