<?php

declare(strict_types=1);

namespace App\Infrastructure\Tenancy;

use App\Application\Tenancy\Permission;
use App\Application\Tenancy\ReportId;
use App\Application\Tenancy\StaffSessionService;
use App\Application\Tenancy\TenantPermissionPolicy;
use Domain\Tenancy\TenantId;
use Illuminate\Support\Facades\DB;
use SensitiveParameter;

final readonly class AuthorizedTenantReports
{
    public function __construct(private StaffSessionService $sessions,private TenantPermissionPolicy $policy,private TenantReportScheduler $scheduler,private CompletedTenantReportReader $reader) {}

    public function schedule(string $host,#[SensitiveParameter] string $token,TenantId $tenant,ReportId $report): void
    {
        DB::transaction(function () use ($host,$token,$tenant,$report): void {
            $actor=$this->sessions->authenticate($host,$token);
            $this->policy->tenant($actor,$tenant,Permission::TenantRead);
            $this->scheduler->enqueue($actor->scope(),$tenant,$actor->tenantRevision,$report);
        });
    }

    public function read(string $host,#[SensitiveParameter] string $token,TenantId $tenant,ReportId $report): string
    {
        return DB::transaction(function () use ($host,$token,$tenant,$report): string {
            $actor=$this->sessions->authenticate($host,$token);
            $this->policy->tenant($actor,$tenant,Permission::TenantRead);
            return $this->reader->read($actor->scope(),$tenant,$actor->tenantRevision,$report);
        });
    }
}
