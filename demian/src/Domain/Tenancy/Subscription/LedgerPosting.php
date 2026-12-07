<?php
declare(strict_types=1);
namespace Domain\Tenancy\Subscription;

use DomainException;

final readonly class LedgerPosting
{
    public const RECEIVABLE='usage_receivable';
    public const REVENUE='usage_revenue';
    public const MAX_AMOUNT=1000000000000;

    /** Round once per immutable source event, half up, without floats. */
    public static function rate(int $units,int $numerator,int $denominator): int
    {
        if ($units<1 || $units>1000 || $numerator<1 || $numerator>1000000000 || $denominator<1 || $denominator>1000 || $numerator*2<$denominator) throw new DomainException('Invalid rating terms.');
        $product=$units*$numerator;
        $amount=intdiv($product,$denominator)+(2*($product%$denominator)>=$denominator?1:0);
        if ($amount<1 || $amount>self::MAX_AMOUNT) throw new DomainException('Invalid rated amount.');
        return $amount;
    }

    public function __construct(public string $currency,public int $amount,public bool $reversal=false)
    {
        // Reuse the exact commercial currency allowlist, not a new currency authority.
        new CommercialPlanTerms('ledger',1,$currency,$amount,'month');
        if ($amount<1 || $amount>self::MAX_AMOUNT) throw new DomainException('Invalid posting amount.');
    }

    public function lines(): array
    {
        return [
            ['line_no'=>1,'account'=>self::RECEIVABLE,'side'=>$this->reversal?'credit':'debit','amount_minor'=>$this->amount,'currency'=>$this->currency],
            ['line_no'=>2,'account'=>self::REVENUE,'side'=>$this->reversal?'debit':'credit','amount_minor'=>$this->amount,'currency'=>$this->currency],
        ];
    }
}
