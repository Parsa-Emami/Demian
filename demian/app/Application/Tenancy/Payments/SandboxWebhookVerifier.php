<?php
declare(strict_types=1);
namespace App\Application\Tenancy\Payments;

use Domain\Shared\Clock;
use DomainException;
use SensitiveParameter;

/** Versioned local sandbox protocol. Not a Stripe/Adyen signature verifier. */
final readonly class SandboxWebhookVerifier
{
    public function __construct(private Clock $clock) {}
    public function verify(#[SensitiveParameter] string $raw,string $timestamp,string $keyId,#[SensitiveParameter] string $signature,#[SensitiveParameter] array $keys): VerifiedWebhook
    {
        if (strlen($raw)>4096 || !preg_match('/\A[1-9][0-9]{9}\z/D',$timestamp) ||
            !preg_match('/\A[a-z0-9_-]{1,32}\z/D',$keyId) || !preg_match('/\A[0-9a-f]{64}\z/D',$signature) ||
            count($keys)<1 || count($keys)>2 || !isset($keys[$keyId]) ||
            !is_string($keys[$keyId]) || strlen($keys[$keyId])<32 || strlen($keys[$keyId])>128 ||
            abs($this->clock->now()->getTimestamp()-(int)$timestamp)>300) throw new DomainException('Webhook denied.');
        $expected=hash_hmac('sha256','sandbox-v1.'.$keyId.'.'.$timestamp.'.'.$raw,$keys[$keyId]);
        if (!hash_equals($expected,$signature)) throw new DomainException('Webhook denied.');
        try {$data=json_decode($raw,true,8,JSON_THROW_ON_ERROR);}
        catch (\JsonException) {throw new DomainException('Webhook denied.');}
        // Exact canonical schema also rejects duplicate keys, coercion, ambiguous whitespace and extra fields.
        if (!is_array($data) || array_keys($data)!==['event_id','provider_key','amount_minor','currency','sequence','status','reference'] ||
            json_encode($data,JSON_UNESCAPED_SLASHES|JSON_THROW_ON_ERROR)!==$raw ||
            !is_string($data['event_id']) || !preg_match('/\Aevt_[0-9a-f]{32}\z/D',$data['event_id']) ||
            !is_string($data['provider_key']) || !is_int($data['amount_minor']) || !is_string($data['currency']) ||
            !is_int($data['sequence']) || $data['sequence']<1 || $data['sequence']>2147483647 ||
            !in_array($data['status'],['accepted','rejected'],true) || !is_string($data['reference']) ||
            !preg_match('/\Asbx_[0-9a-f]{64}\z/D',$data['reference'])) throw new DomainException('Webhook denied.');
        return new VerifiedWebhook($data['event_id'],new PaymentRequest($data['provider_key'],$data['amount_minor'],$data['currency']),$data['sequence'],$data['status'],hash('sha256',$data['reference']),hash('sha256',$raw));
    }
}
