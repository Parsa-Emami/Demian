<?php
declare(strict_types=1);
namespace App\Application\Analytics;

use DomainException;

final class ObservedSaasRevenue
{
    public const MAX_ACCOUNTS=20;
    public const MIN_ACCOUNTS=3;
    public const MAX_RECORDS=1000;
    private const CURRENCIES=['EUR','GBP','IRR','JPY','USD'];
    private const FIELDS=['usage_charge_minor','usage_reversal_minor','invoice_net_minor','invoice_tax_minor','invoice_total_minor','credit_net_minor','credit_tax_minor','credit_total_minor','journal_count','invoice_count','credit_count'];

    private static function amount(mixed $value): int
    {
        if (!is_int($value) || $value<0 || $value>1000000000000000) throw new DomainException('Invalid billing evidence amount.');
        return $value;
    }

    private static function currency(string $value): string
    {
        if (!in_array($value,self::CURRENCIES,true)) throw new DomainException('Invalid billing denomination.');
        return $value;
    }

    private static function add(array &$target,string $field,int $amount): void
    {
        $old=$target[$field]??0;
        if ($amount<0 || $old>PHP_INT_MAX-$amount) throw new DomainException('Billing arithmetic overflow.');
        $target[$field]=$old+$amount;
    }

    private static function divide(int $num,int $den): int
    {
        return intdiv($num,$den)+(2*($num%$den)>=$den?1:0);
    }

    public static function summarize(array $accounts): array
    {
        if (count($accounts)>self::MAX_ACCOUNTS) throw new DomainException('Billing account limit.');
        $groups=[];$states=array_fill_keys(['unconfigured','trial','active','grace','suspended','cancelled'],0);$seen=[];
        foreach ($accounts as $a) {
            $id=$a['account'];$state=$a['state'];
            if (!is_string($id) || $id==='' || isset($seen[$id]) || !array_key_exists($state,$states)) throw new DomainException('Invalid billing account.');
            $seen[$id]=true;$states[$state]++;
            if ($a['plan']!==null) {
                $plan=$a['plan'];$c=self::currency($plan['currency']);$price=self::amount($plan['price_minor']);
                if ($price>1000000000000 || !in_array($plan['interval'],['month','year'],true) || $state==='unconfigured') throw new DomainException('Invalid plan evidence.');
                $groups[$c]['plan_accounts'][$id]=true;
                if ($state==='active' && $price>0) {
                    $groups[$c]['active_priced'][$id]=true;
                    $groups[$c]['plan_value']??=[];
                    self::add($groups[$c]['plan_value'],'annual_minor',$price*($plan['interval']==='month'?12:1));
                }
            } elseif ($state==='active') throw new DomainException('Active account lacks pinned plan.');
            foreach (['current','previous'] as $period) {
                foreach ($a[$period] as $currency=>$row) {
                    $c=self::currency($currency);
                    $keys=array_keys($row);sort($keys);$expected=self::FIELDS;sort($expected);
                    if ($keys!==$expected) throw new DomainException('Invalid period evidence.');
                    if ($row['invoice_net_minor']+$row['invoice_tax_minor']!==$row['invoice_total_minor'] || $row['credit_net_minor']+$row['credit_tax_minor']!==$row['credit_total_minor']) throw new DomainException('Invoice arithmetic mismatch.');
                    $groups[$c][$period]['totals']??=[];
                    foreach (self::FIELDS as $field) self::add($groups[$c][$period]['totals'],$field,self::amount($row[$field]));
                    if ($row['journal_count']>0) $groups[$c][$period]['journal_accounts'][$id]=true;
                    if ($row['invoice_count']+$row['credit_count']>0) $groups[$c][$period]['document_accounts'][$id]=true;
                }
            }
        }
        ksort($groups);$currencies=[];
        foreach ($groups as $currency=>$g) {
            $priced=count($g['active_priced']??[]);
            $planVisible=$priced>=self::MIN_ACCOUNTS;
            $annual=$planVisible?$g['plan_value']['annual_minor']:null;
            $out=['currency'=>$currency,'active_priced_accounts'=>$planVisible?$priced:null,'contracted_annualized_plan_minor'=>$annual,
                'contracted_monthly_equivalent_minor'=>$annual===null?null:self::divide($annual,12),
                'contracted_monthly_equivalent_per_priced_account_minor'=>$annual===null?null:self::divide($annual,12*$priced),
                'mrr_minor'=>null,'arr_minor'=>null,'arpa_minor'=>null];
            foreach (['current','previous'] as $period) {
                $p=$g[$period]??[];$t=$p['totals']??[];
                $ledger=count($p['journal_accounts']??[])>=self::MIN_ACCOUNTS;
                $docs=count($p['document_accounts']??[])>=self::MIN_ACCOUNTS;
                $row=[];
                foreach (self::FIELDS as $field) $row[$field]=(str_starts_with($field,'usage_')||$field==='journal_count'?$ledger:$docs)?($t[$field]??0):null;
                $row['net_posted_usage_minor']=$ledger?$row['usage_charge_minor']-$row['usage_reversal_minor']:null;
                $row['net_invoiced_ex_tax_minor']=$docs?$row['invoice_net_minor']-$row['credit_net_minor']:null;
                $row['net_document_total_minor']=$docs?$row['invoice_total_minor']-$row['credit_total_minor']:null;
                $out[$period]=$row;
            }
            if (!$planVisible && $out['current']['journal_count']===null && $out['previous']['journal_count']===null && $out['current']['invoice_count']===null && $out['previous']['invoice_count']===null) continue;
            $a=$out['current']['net_posted_usage_minor'];$b=$out['previous']['net_posted_usage_minor'];
            $out['comparison']=['net_posted_usage_change_minor'=>$a!==null&&$b!==null?$a-$b:null,'net_posted_usage_change_percent'=>$a!==null&&$b!==null&&$b>0?round(100*($a-$b)/$b,2):null];
            $currencies[]=$out;
        }
        return ['account_states'=>count($accounts)>=self::MIN_ACCOUNTS?$states:null,'currencies'=>$currencies];
    }

    public static function emptyPeriod(): array {return array_fill_keys(self::FIELDS,0);}
}
