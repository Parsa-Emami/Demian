<?php
declare(strict_types=1);
namespace App\Application\Tenancy;
use DateTimeImmutable;
use DomainException;
final readonly class DomainOwnershipObservation
{
    public function __construct(public HostName $host,public array $txt,public int $ttl,public DateTimeImmutable $observedAt)
    {
        if (!array_is_list($txt) || count($txt)!==1 || !is_string($txt[0]) || !preg_match('/\Ademian-verification=[0-9a-f]{64}\z/D',$txt[0]) || $ttl<1 || $ttl>86400) throw new DomainException('Invalid DNS observation.');
    }
    public function digest(): string {return hash('sha256',json_encode([$this->host->value,$this->txt,$this->ttl,$this->observedAt->format('U.u')],JSON_THROW_ON_ERROR));}
}
