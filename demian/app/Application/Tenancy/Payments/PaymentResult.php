<?php
declare(strict_types=1);
namespace App\Application\Tenancy\Payments;

use DomainException;

final readonly class PaymentResult
{
    public function __construct(public string $provider, public PaymentRequest $request, public string $status, public string $referenceDigest)
    {
        if (!in_array($provider,['fake','sandbox'],true) || !in_array($status,['accepted','rejected'],true) || !preg_match('/\A[0-9a-f]{64}\z/D',$referenceDigest)) {
            throw new DomainException('Invalid payment result.');
        }
    }
}
