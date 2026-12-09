<?php
declare(strict_types=1);
namespace App\Application\Tenancy;
use DateTimeImmutable;
use DomainException;
final readonly class DomainTlsApproval
{
    public function __construct(public HostName $host,public string $profile,public string $dnsDigest,public string $certificateDigest,public DateTimeImmutable $observedAt,public DateTimeImmutable $expiresAt)
    {
        if (!in_array($profile,['pages','cpanel','reverse-proxy'],true) || $expiresAt<=$observedAt) throw new DomainException('Invalid TLS approval.');
        foreach ([$dnsDigest,$certificateDigest] as $digest) if (!preg_match('/\A[0-9a-f]{64}\z/D',$digest) || $digest===str_repeat('0',64)) throw new DomainException('Invalid TLS approval.');
    }
}
