<?php
declare(strict_types=1);
namespace App\Application\Tenancy;
/** Operator-only DNS read port. Never use a user supplied DNS server or request-time lookup. */
interface DomainTxtObserver
{
    public function observe(HostName $host): DomainOwnershipObservation;
}
