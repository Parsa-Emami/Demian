<?php
declare(strict_types=1);
namespace App\Infrastructure\Tenancy;
use App\Application\Tenancy\DomainOwnershipObservation;
use App\Application\Tenancy\DomainTxtObserver;
use App\Application\Tenancy\HostName;
use Domain\Shared\Clock;
use DomainException;

/** Explicit CLI operator probe only; system recursive resolver, not DNSSEC proof. */
final readonly class NativeDomainTxtObserver implements DomainTxtObserver
{
    public function __construct(private Clock $clock) {}
    public function observe(HostName $host): DomainOwnershipObservation
    {
        if (PHP_SAPI!=='cli' || strlen($host->value)>230 || preg_match('/(?:^|\.)(?:test|example|localhost|local|internal|invalid|onion|github\.io|demiancafe\.ir)\z/D',$host->value)) throw new DomainException('DNS observation unavailable.');
        $name='_demian-verify.'.$host->value;
        $records=@dns_get_record($name.'.',DNS_TXT);
        if (!is_array($records) || count($records)!==1) throw new DomainException('DNS observation unavailable.');
        $r=$records[0];
        if (($r['type']??null)!=='TXT' || strtolower(rtrim($r['host']??'','.'))!==$name ||
            !is_string($r['txt']??null) || !is_int($r['ttl']??null)) throw new DomainException('DNS observation unavailable.');
        return new DomainOwnershipObservation($host,[$r['txt']],$r['ttl'],$this->clock->now());
    }
}
