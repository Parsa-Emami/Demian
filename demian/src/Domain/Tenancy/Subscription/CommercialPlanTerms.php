<?php
declare(strict_types=1);
namespace Domain\Tenancy\Subscription;

use DateTimeImmutable;
use DateTimeZone;
use DomainException;

final readonly class CommercialPlanTerms
{
    // Explicit supported fixture currencies; never infer fractional digits from a symbol.
    private const MINOR_DIGITS=['EUR'=>2,'GBP'=>2,'IRR'=>2,'JPY'=>0,'USD'=>2];

    public function __construct(
        public string $code,
        public int $version,
        public string $currency,
        public int $priceMinor,
        public string $interval,
    ) {
        if (!preg_match('/\A[a-z][a-z0-9-]{1,39}\z/D',$code) || $version<1 || !array_key_exists($currency,self::MINOR_DIGITS) || $priceMinor<0 || $priceMinor>1000000000000 || !in_array($interval,['month','year'],true)) throw new DomainException('Invalid commercial plan terms.');
    }

    public function minorDigits(): int { return self::MINOR_DIGITS[$this->currency]; }

    /** End of one calendar period; always derive from the original UTC anchor to avoid month-end drift. */
    public function boundary(DateTimeImmutable $anchor,int $periods=1): DateTimeImmutable
    {
        if ($periods<1 || $periods>120) throw new DomainException('Invalid billing period count.');
        $anchor=$anchor->setTimezone(new DateTimeZone('UTC'));
        $months=$periods*($this->interval==='year'?12:1);
        $first=$anchor->setDate((int)$anchor->format('Y'),(int)$anchor->format('n'),1)->modify('+'.$months.' months');
        return $first->setDate((int)$first->format('Y'),(int)$first->format('n'),min((int)$anchor->format('j'),(int)$first->format('t')));
    }

    public function snapshot(): array
    {
        return ['code'=>$this->code,'version'=>$this->version,'currency'=>$this->currency,'price_minor'=>$this->priceMinor,'minor_digits'=>$this->minorDigits(),'interval'=>$this->interval];
    }
}
