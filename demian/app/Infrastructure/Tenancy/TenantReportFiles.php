<?php

declare(strict_types=1);

namespace App\Infrastructure\Tenancy;

use App\Application\Tenancy\ReportId;
use App\Application\Tenancy\TenantReportNamespace;
use Domain\Tenancy\Scope;
use Domain\Tenancy\TenantId;
use Illuminate\Support\Facades\DB;
use RuntimeException;

final readonly class TenantReportFiles
{
    public const MAX_BYTES=1048576;

    public function __construct(private TenantWorkGuard $guard,private ?string $root=null) {}

    private function directory(string $path): void
    {
        clearstatcache(true,$path);
        if (is_link($path) || (!is_dir($path) && !@mkdir($path,0700) && !is_dir($path))) throw new RuntimeException('Unsafe report directory.');
        clearstatcache(true,$path);
        if (is_link($path) || realpath($path)!==$path || (fileperms($path)&0077)!==0) throw new RuntimeException('Unsafe report directory.');
    }

    private function path(TenantId $id,int $revision,ReportId $report): string
    {
        $root=$this->root??storage_path('app/dea-private-reports');
        if (!str_starts_with($root,'/') || str_ends_with($root,'/') || realpath(dirname($root))!==dirname($root)) throw new RuntimeException('Invalid private report root.');
        $this->directory($root);
        $dir=$root;
        foreach (explode('/',TenantReportNamespace::directory($id,$revision)) as $segment) {
            $dir.='/'.$segment;
            $this->directory($dir);
        }
        return $root.'/'.TenantReportNamespace::path($id,$revision,$report);
    }

    private function readFile(string $path): ?string
    {
        clearstatcache(true,$path);
        if (is_link($path)) throw new RuntimeException('Unsafe report file.');
        if (!file_exists($path)) return null;
        if (!is_file($path) || (fileperms($path)&0077)!==0 || filesize($path)>self::MAX_BYTES) throw new RuntimeException('Unsafe report file.');
        $content=file_get_contents($path,false,null,0,self::MAX_BYTES+1);
        if ($content===false || strlen($content)<1 || strlen($content)>self::MAX_BYTES) throw new RuntimeException('Invalid report file.');
        return $content;
    }

    public function write(Scope $scope,TenantId $id,int $revision,ReportId $report,string $content): void
    {
        if (strlen($content)<1 || strlen($content)>self::MAX_BYTES) throw new RuntimeException('Invalid report size.');
        DB::transaction(function () use ($scope,$id,$revision,$report,$content): void {
            $this->guard->requireCurrent($scope,$id,$revision);
            $path=$this->path($id,$revision,$report);
            $existing=$this->readFile($path);
            if ($existing!==null) {
                if ($existing!==$content) throw new RuntimeException('Immutable report conflict.');
                return;
            }
            $temporary=dirname($path).'/.'.bin2hex(random_bytes(16)).'.tmp';
            $handle=fopen($temporary,'xb');
            if ($handle===false) throw new RuntimeException('Report staging failed.');
            try {
                try {
                    if (!chmod($temporary,0600) || fwrite($handle,$content)!==strlen($content) || !fflush($handle)) throw new RuntimeException('Report staging failed.');
                } finally { fclose($handle); }
                if (!@link($temporary,$path) && $this->readFile($path)!==$content) throw new RuntimeException('Report publication conflict.');
            } finally { unlink($temporary); }
        });
    }

    public function read(Scope $scope,TenantId $id,int $revision,ReportId $report): ?string
    {
        return DB::transaction(function () use ($scope,$id,$revision,$report): ?string {
            $this->guard->requireCurrent($scope,$id,$revision);
            return $this->readFile($this->path($id,$revision,$report));
        });
    }
}
