<?php
declare(strict_types=1);
namespace App\Infrastructure\Tenancy;

use App\Application\Tenancy\HostName;
use App\Application\Tenancy\ContextDenied;
use Illuminate\Support\Facades\DB;

final class LegacyHostBoundary
{
    public static function enabled(): bool
    {
        $mode=config('dea-legacy-boundary.enabled',false);
        if (!is_bool($mode)) throw new ContextDenied();
        return $mode;
    }

    /** No wildcard, suffix matching, port, IP, forwarded host or fallback. */
    private static function hosts(): array
    {
        $configured=config('dea-legacy-boundary.hosts');
        if (!is_array($configured) || !array_is_list($configured) || count($configured)<1 || count($configured)>16) throw new ContextDenied();
        $hosts=[];
        foreach ($configured as $raw) {
            if (!is_string($raw) || $raw!==trim($raw)) throw new ContextDenied();
            $host=(new HostName($raw))->value;
            if (isset($hosts[$host])) throw new ContextDenied();
            $hosts[$host]=true;
        }
        return $hosts;
    }

    public static function permitLegacy(string $raw): void
    {
        $host=(new HostName($raw))->value;
        if (!isset(self::hosts()[$host])) throw new ContextDenied();
        // A pending, active or revoked mapping is never a legacy origin.
        if (DB::table('dea_verified_hosts')->where('host',$host)->exists() ||
            DB::table('dea_provisioning')->where('host',$host)->exists()) throw new ContextDenied();
    }

    public static function permitProvisioning(HostName $host): void
    {
        if (self::enabled() && isset(self::hosts()[$host->value])) throw new ContextDenied();
    }
}
