<?php
declare(strict_types=1);
namespace App\Infrastructure\Tenancy\Payments;

use App\Application\Tenancy\Payments\PaymentRequest;

/** Trusted sandbox-only transport. No card data or customer identity in this contract. */
interface SandboxTransport
{
    public function send(PaymentRequest $request,int $timeoutMilliseconds): array;
}
