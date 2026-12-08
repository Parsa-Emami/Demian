<?php
declare(strict_types=1);
namespace App\Application\Tenancy\Pos;

use Domain\Shared\Clock;
use DomainException;
use SensitiveParameter;

final readonly class SignedPosFixtureAdapter implements PosAdapter
{
    public function __construct(private Clock $clock) {}

    public function verify(string $binding,#[SensitiveParameter] string $raw,string $timestamp,string $keyId,#[SensitiveParameter] string $signature,#[SensitiveParameter] array $keys): PosEventV1
    {
        if (strlen($raw)>2048 || !preg_match('/\A[a-f0-9]{64}\z/D',$binding) || !preg_match('/\A[1-9][0-9]{9}\z/D',$timestamp) || abs($this->clock->now()->getTimestamp()-(int)$timestamp)>300 || !preg_match('/\A[a-z0-9_-]{1,32}\z/D',$keyId) || !preg_match('/\A[a-f0-9]{64}\z/D',$signature) || count($keys)<1 || count($keys)>2 || !isset($keys[$keyId]) || !is_string($keys[$keyId]) || !preg_match('/\A[a-f0-9]{64}\z/D',$keys[$keyId])) throw new DomainException('POS signature denied.');
        $expected=hash_hmac('sha256','demian-pos-v1.'.$binding.'.'.$keyId.'.'.$timestamp.'.'.$raw,hex2bin($keys[$keyId]));
        if (!hash_equals($expected,$signature)) throw new DomainException('POS signature denied.');
        $d=json_decode($raw,true,8,JSON_THROW_ON_ERROR);
        if (!is_array($d) || array_keys($d)!==['schema_version','event_id','receipt_id','sequence','kind','currency','gross_minor','discount_minor','adjustment_minor','occurred_at','native_receipt_id'] || json_encode($d,JSON_THROW_ON_ERROR|JSON_UNESCAPED_SLASHES)!==$raw || $d['schema_version']!==1) throw new DomainException('POS schema denied.');
        foreach (['event_id','receipt_id','kind','currency','occurred_at'] as $k) if (!is_string($d[$k])) throw new DomainException('POS schema denied.');
        foreach (['sequence','gross_minor','discount_minor','adjustment_minor'] as $k) if (!is_int($d[$k])) throw new DomainException('POS schema denied.');
        if ($d['native_receipt_id']!==null && !is_string($d['native_receipt_id'])) throw new DomainException('POS schema denied.');
        return new PosEventV1($d['event_id'],$d['receipt_id'],$d['sequence'],$d['kind'],$d['currency'],$d['gross_minor'],$d['discount_minor'],$d['adjustment_minor'],$d['occurred_at'],$d['native_receipt_id']);
    }
}
