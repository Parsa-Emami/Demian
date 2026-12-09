<?php
declare(strict_types=1);
namespace App\Application\Analytics;

use DomainException;

final class ObservedCampaignPerformance
{
    private static function ratio(int $part,int $whole): ?float
    {
        return $whole>0?round(100*$part/$whole,2):null;
    }

    private static function aggregate(array $rows): array
    {
        $total=['campaigns'=>0,'mature_campaigns'=>0,'budget_minor'=>0,'issued_minor'=>0,'issued'=>0,'redeemed'=>0,'expired'=>0,'outstanding'=>0,'verified_runs'=>0,'gross_minor'=>0,'discount_minor'=>0];
        $participants=[];$redeemers=[];
        foreach ($rows as $r) {
            $total['campaigns']++;$total['mature_campaigns']+=(int)$r['mature'];
            foreach (['budget_minor','issued_minor','issued','redeemed','expired','outstanding','verified_runs','gross_minor','discount_minor'] as $k) $total[$k]+=$r[$k];
            foreach ($r['participants'] as $id) $participants[$id]=true;
            foreach ($r['redeemers'] as $id) $redeemers[$id]=true;
        }
        $n=count($participants);$m=count($redeemers);
        $safe=$m>=ObservedRetention::MIN_GROUP;
        $rateSafe=$total['redeemed']>=ObservedRetention::MIN_GROUP && $total['issued']-$total['redeemed']>=ObservedRetention::MIN_GROUP && $safe;
        return ['campaigns'=>$total['campaigns'],'mature_campaigns'=>$total['mature_campaigns'],'budget_minor'=>$total['budget_minor'],'issued_minor'=>$total['issued_minor'],'issued'=>$total['issued'],
            'redeemed'=>$total['redeemed'],'expired'=>$total['expired'],'outstanding'=>$total['outstanding'],
            'budget_utilization_percent'=>self::ratio($total['issued_minor'],$total['budget_minor']),
            'verified_runs'=>$n>=ObservedRetention::MIN_GROUP?$total['verified_runs']:null,'participating_members'=>$n>=ObservedRetention::MIN_GROUP?$n:null,
            'redeeming_members'=>$safe?$m:null,'redemption_percent'=>$rateSafe?self::ratio($total['redeemed'],$total['issued']):null,
            'gross_receipt_minor'=>$safe?$total['gross_minor']:null,'coupon_discount_minor'=>$safe?$total['discount_minor']:null,
            'net_receipt_minor'=>$safe?$total['gross_minor']-$total['discount_minor']:null];
    }

    public static function summarize(array $rows): array
    {
        if (count($rows)>20) throw new DomainException('Campaign evidence exceeds limit.');
        $groups=[];$seen=[];
        foreach ($rows as $r) {
            if (!in_array($r['period'],['current','previous'],true) || !preg_match('/\A[A-Z]{3}\z/D',$r['currency']) || isset($seen[$r['competition']])) throw new DomainException('Invalid campaign scope.');
            $seen[$r['competition']]=true;
            foreach (['budget_minor','issued_minor','issued','redeemed','expired','outstanding','verified_runs','gross_minor','discount_minor'] as $k) if (!is_int($r[$k]) || $r[$k]<0 || $r[$k]>100000000000000) throw new DomainException('Invalid campaign amount.');
            if ($r['budget_minor']<1 || $r['budget_minor']>1000000000000 || $r['issued_minor']>$r['budget_minor'] || $r['issued']>100 || $r['verified_runs']>100 || $r['redeemed']+$r['expired']+$r['outstanding']!==$r['issued'] || $r['discount_minor']>$r['gross_minor'] || $r['discount_minor']>$r['issued_minor'] || ($r['mature'] && $r['outstanding']!==0) || count(array_unique($r['redeemers']))!==$r['redeemed'] || count(array_diff($r['redeemers'],$r['participants']))!==0 || count(array_unique($r['participants']))>$r['verified_runs'] || $r['issued']>count(array_unique($r['participants']))) throw new DomainException('Campaign evidence inconsistent.');
            $groups[$r['currency']][$r['period']][]=$r;
        }
        ksort($groups);$out=[];
        foreach ($groups as $currency=>$g) {
            $current=$g['current']??[];$previous=$g['previous']??[];
            $a=self::aggregate($current);$b=self::aggregate($previous);
            $am=self::aggregate(array_values(array_filter($current,static fn($r)=>$r['mature'])));
            $bm=self::aggregate(array_values(array_filter($previous,static fn($r)=>$r['mature'])));
            $delta=$am['net_receipt_minor']!==null && $bm['net_receipt_minor']!==null?$am['net_receipt_minor']-$bm['net_receipt_minor']:null;
            $percent=$delta!==null && $bm['net_receipt_minor']>0?round(100*$delta/$bm['net_receipt_minor'],2):null;
            $out[]=['currency'=>$currency,'current'=>$a,'previous'=>$b,'mature_current'=>$am,'mature_previous'=>$bm,
                'comparison'=>['mature_net_receipt_change_minor'=>$delta,'mature_net_receipt_change_percent'=>$percent,'causal_uplift_minor'=>null,'roi_percent'=>null]];
        }
        return $out;
    }
}
