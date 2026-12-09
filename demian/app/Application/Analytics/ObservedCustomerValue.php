<?php
declare(strict_types=1);
namespace App\Application\Analytics;

use DomainException;

final class ObservedCustomerValue
{
    private const MAX_AMOUNT=1000000000000;
    public const MAX_RECEIPTS=1000;

    private static function average(int $total,int $count): int
    {
        return intdiv($total+intdiv($count,2),$count);
    }

    public static function summarize(array $rows): array
    {
        if (count($rows)>self::MAX_RECEIPTS) throw new DomainException('Receipt evidence exceeds limit.');
        $currencies=[];$seen=[];
        foreach ($rows as $row) {
            $currency=$row['currency'];$gross=$row['gross_minor'];$discount=$row['discount_minor'];
            if (!is_string($currency) || !preg_match('/\A[A-Z]{3}\z/D',$currency) || !is_int($gross) || !is_int($discount) || $gross<1 || $gross>self::MAX_AMOUNT || $discount<1 || $discount>$gross || !is_string($row['receipt']) || !is_string($row['subject']) || $row['receipt']==='' || $row['subject']==='' || isset($seen[$row['receipt']])) throw new DomainException('Invalid receipt evidence.');
            $seen[$row['receipt']]=true;
            $currencies[$currency]??=['gross'=>0,'discount'=>0,'receipts'=>0,'subjects'=>[]];
            $group=&$currencies[$currency];
            $group['gross']+=$gross;$group['discount']+=$discount;$group['receipts']++;
            $group['subjects'][$row['subject']]??=['receipts'=>0,'net'=>0];
            $group['subjects'][$row['subject']]['receipts']++;$group['subjects'][$row['subject']]['net']+=$gross-$discount;
            unset($group);
        }
        ksort($currencies);$out=[];
        foreach ($currencies as $currency=>$g) {
            $members=count($g['subjects']);
            if ($members<ObservedRetention::MIN_GROUP) continue;
            $net=$g['gross']-$g['discount'];$repeat=0;$segments=['single'=>['members'=>0,'net_minor'=>0],'repeat'=>['members'=>0,'net_minor'=>0]];
            foreach ($g['subjects'] as $s) {
                $key=$s['receipts']>1?'repeat':'single';
                $segments[$key]['members']++;$segments[$key]['net_minor']+=$s['net'];
                if ($key==='repeat') $repeat++;
            }
            $safe=$repeat>=ObservedRetention::MIN_GROUP && $members-$repeat>=ObservedRetention::MIN_GROUP;
            $out[]=['currency'=>$currency,'redeeming_members'=>$members,'receipt_count'=>$g['receipts'],'gross_receipt_minor'=>$g['gross'],'coupon_discount_minor'=>$g['discount'],'net_receipt_minor'=>$net,
                'average_net_order_minor'=>self::average($net,$g['receipts']),'observed_net_value_per_redeemer_minor'=>self::average($net,$members),
                'receipts_per_redeemer'=>round($g['receipts']/$members,2),'repeat_redeemers'=>$safe?$repeat:null,'repeat_rate_percent'=>$safe?round(100*$repeat/$members,2):null,'segments'=>$safe?$segments:null,
                'lifetime_value_minor'=>null,'acquisition_cost_minor'=>null,'clv_cac_ratio'=>null,'profit_minor'=>null];
        }
        return $out;
    }
}
