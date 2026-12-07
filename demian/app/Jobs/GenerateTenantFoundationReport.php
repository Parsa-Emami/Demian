<?php

declare(strict_types=1);

namespace App\Jobs;

use App\Application\Tenancy\ReportId;
use App\Infrastructure\Tenancy\TenantReportRunner;
use Domain\Tenancy\TenantId;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;

final class GenerateTenantFoundationReport implements ShouldQueue
{
    use Queueable;

    public int $tries=3;
    public int $timeout=30;

    public function __construct(public readonly string $tenantId,public readonly string $reportId) {}

    public function handle(TenantReportRunner $runner): void
    {
        $runner->run(new TenantId($this->tenantId),new ReportId($this->reportId));
    }
}
