<?php

declare(strict_types=1);

namespace App\Infrastructure\Tenancy;

use App\Application\Tenancy\ContextDenied;
use App\Application\Tenancy\ReportId;
use App\Jobs\GenerateTenantFoundationReport;
use Domain\Shared\Clock;
use Domain\Tenancy\Scope;
use Domain\Tenancy\TenantId;
use Illuminate\Support\Facades\Bus;
use Illuminate\Support\Facades\DB;

final readonly class TenantReportScheduler
{
    public const QUEUE='dea-tenant-reports';

    public function __construct(private TenantWorkGuard $guard,private Clock $clock) {}

    public function enqueue(Scope $scope,TenantId $id,int $revision,ReportId $report): void
    {
        $pending=DB::transaction(function () use ($scope,$id,$revision,$report): bool {
            $this->guard->requireCurrent($scope,$id,$revision);
            $row=DB::table('dea_report_jobs')->where('tenant_id',$id->value)->where('id',$report->value)->lockForUpdate()->first();
            if ($row) {
                if ((int)$row->tenant_revision!==$revision || $row->state==='rejected') throw new ContextDenied();
                return $row->state==='pending';
            }
            DB::table('dea_report_jobs')->insert(['tenant_id'=>$id->value,'id'=>$report->value,'tenant_revision'=>$revision,'state'=>'pending','sha256'=>null,'bytes'=>null,'created_at'=>TenantRows::stamp($this->clock->now()),'finished_at'=>null]);
            return true;
        });
        if ($pending) Bus::dispatch((new GenerateTenantFoundationReport($id->value,$report->value))->onQueue(self::QUEUE)->afterCommit());
    }
}
