<?php
declare(strict_types=1);
namespace App\Application\Tenancy\Payments;

/** A provider must bind retries to the identical key and terms; never treat acceptance as settlement. */
interface PaymentProvider
{
    public function name(): string;
    public function submit(PaymentRequest $request): PaymentResult;
}
