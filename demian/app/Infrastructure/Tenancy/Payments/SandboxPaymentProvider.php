<?php
declare(strict_types=1);
namespace App\Infrastructure\Tenancy\Payments;

use App\Application\Tenancy\Payments\PaymentMismatch;
use App\Application\Tenancy\Payments\PaymentProvider;
use App\Application\Tenancy\Payments\PaymentRequest;
use App\Application\Tenancy\Payments\PaymentResult;
use App\Application\Tenancy\Payments\PaymentUnavailable;
use SensitiveParameter;

/** Strict protocol adapter; only explicitly injected fixture transports are shipped. */
final readonly class SandboxPaymentProvider implements PaymentProvider
{
    public const TIMEOUT_MS=2000;
    public function __construct(private SandboxTransport $transport) {}
    public function name(): string {return 'sandbox';}
    public function submit(PaymentRequest $request): PaymentResult
    {
        try {$response=$this->transport->send($request,self::TIMEOUT_MS);}
        catch (\Throwable) {throw new PaymentUnavailable();}
        return $this->validate($request,$response);
    }
    private function validate(PaymentRequest $request,#[SensitiveParameter] array $response): PaymentResult
    {
        $keys=array_keys($response);sort($keys,SORT_STRING);
        if ($keys!==['amount_minor','currency','key','provider','reference','status'] ||
            $response['provider']!==$this->name() || $response['key']!==$request->key ||
            $response['amount_minor']!==$request->amountMinor || $response['currency']!==$request->currency ||
            !in_array($response['status'],['accepted','rejected'],true) ||
            !is_string($response['reference']) || !preg_match('/\Asbx_[0-9a-f]{64}\z/D',$response['reference'])) throw new PaymentMismatch();
        return new PaymentResult($this->name(),$request,$response['status'],hash('sha256',$response['reference']));
    }
}
