<?php
declare(strict_types=1);
namespace App\Infrastructure\Tenancy\Payments;

use App\Application\Tenancy\Payments\PaymentProvider;
use App\Application\Tenancy\Payments\PaymentRequest;
use App\Application\Tenancy\Payments\PaymentResult;

/** Local stateless fake; the same immutable request yields the same result. */
final readonly class DeterministicPaymentProvider implements PaymentProvider
{
    public function name(): string {return 'fake';}
    public function submit(PaymentRequest $request): PaymentResult
    {
        return new PaymentResult($this->name(),$request,'accepted',hash('sha256','fake:v1:'.$request->key.':'.$request->amountMinor.':'.$request->currency));
    }
}
