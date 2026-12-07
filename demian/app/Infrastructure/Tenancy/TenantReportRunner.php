<?php

declare(strict_types=1);

namespace App\Infrastructure\Tenancy;

use App\Application\Tenancy\ContextDenied;
use App\Application\Tenancy\ReportId;
use Domain\Shared\Clock;
use Domain\Tenancy\Scope;
use Domain\Tenancy\TenantId;
use Illuminate\Support\Facades\DB;
use RuntimeException;

final readonly class TenantReportRunner
{
    public function __construct(private TenantWorkGuard $guard,private TenantReportFiles $files,private TenantReportCache $metadata,private Clock $clock) {}

    public function run(TenantId $id,ReportId $report): void
    {
        DB::transaction(function () use ($id,$report): void {
            $tenant=$this->guard->lock($id);
            if ($tenant===null) throw new ContextDenied();
            $query=DB::table('dea_report_jobs')->where('tenant_id',$id->value)->where('id',$report->value);
            $row=(clone $query)->lockForUpdate()->first();
            if (!$row) throw new ContextDenied();
            if ($row->state==='rejected' || $row->state==='completed') return;
            if ($row->state!=='pending') throw new ContextDenied();
            $revision=(int)$row->tenant_revision;
            if (!$this->guard->matches($tenant,$revision)) {
                if ($query->where('state','pending')->update(['state'=>'rejected','finished_at'=>TenantRows::stamp($this->clock->now())])!==1) throw new RuntimeException('Concurrent report transition.');
                return;
            }
            $scope=Scope::tenant($id);
            $content=json_encode(['schema'=>1,'kind'=>'tenant-foundation-status','tenant_id'=>$id->value,'tenant_revision'=>$revision,'report_id'=>$report->value,'state'=>'active'],JSON_THROW_ON_ERROR|JSON_UNESCAPED_SLASHES)."\n";
            $digest=hash('sha256',$content);$bytes=strlen($content);
            $this->files->write($scope,$id,$revision,$report,$content);
            $this->metadata->put($scope,$id,$revision,$report,$digest,$bytes);
            if ($query->where('tenant_revision',$revision)->where('state','pending')->update(['state'=>'completed','sha256'=>$digest,'bytes'=>$bytes,'finished_at'=>TenantRows::stamp($this->clock->now())])!==1) throw new RuntimeException('Concurrent report transition.');
        });
    }
}
