<?php

declare(strict_types=1);

namespace App\Infrastructure\Tenancy;

use App\Application\Tenancy\ReportId;
use App\Application\Tenancy\TenantReportNamespace;
use Domain\Tenancy\Scope;
use Domain\Tenancy\TenantId;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use RuntimeException;

final readonly class TenantReportCache
{
    public function __construct(private TenantWorkGuard $guard) {}

    private function valid(mixed $row,TenantId $id,int $revision,ReportId $report): bool
    {
        return is_array($row) && array_keys($row)===['tenant_id','tenant_revision','report_id','sha256','bytes']
            && $row['tenant_id']===$id->value && $row['tenant_revision']===$revision && $row['report_id']===$report->value
            && is_string($row['sha256']) && preg_match('/\A[0-9a-f]{64}\z/D',$row['sha256'])
            && is_int($row['bytes']) && $row['bytes']>=1 && $row['bytes']<=TenantReportFiles::MAX_BYTES;
    }

    public function put(Scope $scope,TenantId $id,int $revision,ReportId $report,string $digest,int $bytes): void
    {
        DB::transaction(function () use ($scope,$id,$revision,$report,$digest,$bytes): void {
            $this->guard->requireCurrent($scope,$id,$revision);
            $row=['tenant_id'=>$id->value,'tenant_revision'=>$revision,'report_id'=>$report->value,'sha256'=>$digest,'bytes'=>$bytes];
            if (!$this->valid($row,$id,$revision,$report)) throw new RuntimeException('Invalid report cache metadata.');
            if (!Cache::store('database')->put(TenantReportNamespace::cacheKey($id,$revision,$report),json_encode($row,JSON_THROW_ON_ERROR),300)) throw new RuntimeException('Report cache write failed.');
        });
    }

    public function get(Scope $scope,TenantId $id,int $revision,ReportId $report): ?array
    {
        return DB::transaction(function () use ($scope,$id,$revision,$report): ?array {
            $this->guard->requireCurrent($scope,$id,$revision);
            $raw=Cache::store('database')->get(TenantReportNamespace::cacheKey($id,$revision,$report));
            if (!is_string($raw) || strlen($raw)>1024) return null;
            $row=json_decode($raw,true);
            return $this->valid($row,$id,$revision,$report)?$row:null;
        });
    }

    public function forget(Scope $scope,TenantId $id,int $revision,ReportId $report): void
    {
        DB::transaction(function () use ($scope,$id,$revision,$report): void {
            $this->guard->requireCurrent($scope,$id,$revision);
            Cache::store('database')->forget(TenantReportNamespace::cacheKey($id,$revision,$report));
        });
    }
}
