<?php
declare(strict_types=1);
namespace App\Application\Tenancy\Payments;

final readonly class VerifiedWebhook
{
    public function __construct(public string $eventId,public PaymentRequest $request,public int $sequence,public string $status,public string $referenceDigest,public string $payloadDigest) {}
}
