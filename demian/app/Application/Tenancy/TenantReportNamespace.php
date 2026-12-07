<?php

declare(strict_types=1);

namespace App\Application\Tenancy;

use Domain\Tenancy\TenantId;
use InvalidArgumentException;

final class TenantReportNamespace
{
    public static function directory(TenantId $tenant,int $revision): string
    {
        if ($revision<1) throw new InvalidArgumentException('Invalid tenant revision.');
        return 'v1/'.$tenant->value.'/r'.$revision;
    }

    public static function cacheKey(TenantId $tenant,int $revision,ReportId $report): string
    {
        return 'dea:report:v1:'.str_replace('/',':',self::directory($tenant,$revision)).':'.$report->value;
    }

    public static function path(TenantId $tenant,int $revision,ReportId $report): string
    {
        return self::directory($tenant,$revision).'/'.$report->value.'.json';
    }
}
