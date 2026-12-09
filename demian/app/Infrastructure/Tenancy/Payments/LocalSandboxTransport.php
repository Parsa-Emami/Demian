<?php
declare(strict_types=1);
namespace App\Infrastructure\Tenancy\Payments;

use App\Application\Tenancy\Payments\PaymentRequest;

/** In-process protocol simulator; no network, external account, or credentials. */
final readonly class LocalSandboxTransport implements SandboxTransport
{
    public function send(PaymentRequest $request,int $timeoutMilliseconds): array
    {
        return ['provider'=>'sandbox','key'=>$request->key,'amount_minor'=>$request->amountMinor,'currency'=>$request->currency,
            'status'=>'accepted','reference'=>'sbx_'.hash('sha256','sandbox:v1:'.$request->key.':'.$request->amountMinor.':'.$request->currency)];
    }
}
