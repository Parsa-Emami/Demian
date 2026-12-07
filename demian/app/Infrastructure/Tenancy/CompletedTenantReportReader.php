<?php

declare(strict_types=1);

namespace App\Infrastructure\Tenancy;

use App\Application\Tenancy\ContextDenied;
use App\Application\Tenancy\ReportId;
use Domain\Tenancy\Scope;
use Domain\Tenancy\TenantId;
use Illuminate\Support\Facades\DB;

final readonly class CompletedTenantReportReader
{
    public function __construct(private TenantWorkGuard $guard,private TenantReportFiles $files) {}

    public function read(Scope $scope,TenantId $tenant,int $revision,ReportId $report): string
    {
        return DB::transaction(function () use ($scope,$tenant,$revision,$report): string {
            $this->guard->requireCurrent($scope,$tenant,$revision);
            $row=DB::table('dea_report_jobs')->where('tenant_id',$tenant->value)->where('id',$report->value)->where('tenant_revision',$revision)->where('state','completed')->lockForUpdate()->first();
            if (!$row || !is_string($row->sha256) || !preg_match('/\A[0-9a-f]{64}\z/D',$row->sha256)) throw new ContextDenied();
            $content=$this->files->read($scope,$tenant,$revision,$report);
            if ($content===null || strlen($content)!==(int)$row->bytes || !hash_equals($row->sha256,hash('sha256',$content))) throw new ContextDenied();
            return $content;
        });
    }
}
