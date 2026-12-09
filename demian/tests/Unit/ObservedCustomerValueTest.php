<?php
declare(strict_types=1);
namespace Tests\Unit;

use App\Application\Analytics\ObservedCustomerValue;
use PHPUnit\Framework\TestCase;

final class ObservedCustomerValueTest extends TestCase
{
    private function row(string $receipt,string $subject,string $currency='IRR',int $gross=2500,int $discount=1000): array
    {
        return ['receipt'=>$receipt,'subject'=>$subject,'currency'=>$currency,'gross_minor'=>$gross,'discount_minor'=>$discount];
    }

    public function test_currency_totals_repeat_segments_and_unavailable_lifetime_metrics(): void
    {
        $rows=[];
        for($i=0;$i<10;$i++){
            $rows[]=$this->row('a'.$i,'p'.$i);
            if($i<5)$rows[]=$this->row('b'.$i,'p'.$i,'IRR',3500,1000);
            if($i<5)$rows[]=$this->row('e'.$i,'p'.$i,'EUR',999,100);
        }
        $rows[]=$this->row('usd','p0','USD');
        $r=ObservedCustomerValue::summarize($rows);
        self::assertSame(['EUR','IRR'],array_column($r,'currency'));
        $irr=$r[1];
        self::assertSame(10,$irr['redeeming_members']);self::assertSame(15,$irr['receipt_count']);
        self::assertSame(42500,$irr['gross_receipt_minor']);self::assertSame(15000,$irr['coupon_discount_minor']);self::assertSame(27500,$irr['net_receipt_minor']);
        self::assertSame(1833,$irr['average_net_order_minor']);self::assertSame(2750,$irr['observed_net_value_per_redeemer_minor']);
        self::assertSame(1.5,$irr['receipts_per_redeemer']);self::assertSame(50.0,$irr['repeat_rate_percent']);
        self::assertSame(['single'=>['members'=>5,'net_minor'=>7500],'repeat'=>['members'=>5,'net_minor'=>20000]],$irr['segments']);
        self::assertSame(4495,$r[0]['net_receipt_minor']);self::assertNull($r[0]['segments']);
        foreach(['lifetime_value_minor','acquisition_cost_minor','clv_cac_ratio','profit_minor'] as $key)self::assertNull($irr[$key]);
        self::assertStringNotContainsString('p0',json_encode($r,JSON_THROW_ON_ERROR));
    }

    public function test_small_groups_duplicate_receipts_and_amount_bounds(): void
    {
        self::assertSame([],ObservedCustomerValue::summarize([$this->row('a','p')]));
        $r=$this->row('r','p');
        foreach([[$r,$r],[$this->row('x','p','IRR',100,101)],[$this->row('x','p','IRR',100,0)],[$this->row('x','p','irr')],[$this->row('x','p','EUR',1000000000001,100)]] as $invalid){
            try {ObservedCustomerValue::summarize($invalid);self::fail('Invalid evidence accepted.');}
            catch(\DomainException $e){self::assertNotSame('',$e->getMessage());}
        }
        $rows=[];
        for($i=0;$i<5;$i++)$rows[]=$this->row('r'.$i,'p'.$i,'IRR',1000000000000,1);
        $summary=ObservedCustomerValue::summarize($rows)[0];
        self::assertSame(4999999999995,$summary['net_receipt_minor']);
        self::assertSame(999999999999,$summary['average_net_order_minor']);
        self::assertNull($summary['repeat_redeemers']);
    }
}
