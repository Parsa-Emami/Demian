<?php
declare(strict_types=1);
namespace App\Application\Tenancy\Payments;

use DomainException;

/** Only opaque correlation and integer monetary terms cross the provider boundary. */
final readonly class PaymentRequest
{
    public function __construct(public string $key, public int $amountMinor, public string $currency)
    {
        if (!preg_match('/\A[0-9a-f]{64}\z/D',$key) || $amountMinor<1 || $amountMinor>200000000000000 || !in_array($currency,['EUR','GBP','IRR','JPY','USD'],true)) {
            throw new DomainException('Invalid payment request.');
        }
    }
}
