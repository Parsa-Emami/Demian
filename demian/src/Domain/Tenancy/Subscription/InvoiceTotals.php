<?php
declare(strict_types=1);
namespace Domain\Tenancy\Subscription;

use DomainException;

final readonly class InvoiceTotals
{
    public const MAX_LINES=100;
    public const MAX_LINE_MINOR=1000000000000;

    public function __construct(public string $currency,public int $taxBasisPoints,public array $amounts)
    {
        new CommercialPlanTerms('invoice',1,$currency,0,'month');
        if ($taxBasisPoints<0 || $taxBasisPoints>10000 || !array_is_list($amounts) || count($amounts)<1 || count($amounts)>self::MAX_LINES) throw new DomainException('Invalid invoice terms.');
        foreach ($amounts as $amount) if (!is_int($amount) || $amount<1 || $amount>self::MAX_LINE_MINOR) throw new DomainException('Invalid invoice amount.');
    }

    public function snapshot(): array
    {
        $net=0;$tax=0;$lines=[];
        foreach ($this->amounts as $amount) {
            $product=$amount*$this->taxBasisPoints;
            $lineTax=intdiv($product,10000)+($product%10000>=5000?1:0);
            $lines[]=['net_minor'=>$amount,'tax_minor'=>$lineTax,'total_minor'=>$amount+$lineTax];
            $net+=$amount;$tax+=$lineTax;
        }
        return ['currency'=>$this->currency,'net_minor'=>$net,'tax_minor'=>$tax,'total_minor'=>$net+$tax,'lines'=>$lines];
    }
}
