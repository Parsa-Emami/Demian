<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Application\Tenancy\ContextDenied;
use App\Application\Tenancy\ReportId;
use App\Application\Tenancy\TenantReportNamespace;
use App\Infrastructure\Tenancy\CompletedTenantReportReader;
use App\Infrastructure\Tenancy\TenantReportCache;
use App\Infrastructure\Tenancy\TenantReportFiles;
use App\Infrastructure\Tenancy\TenantReportRunner;
use App\Infrastructure\Tenancy\TenantReportScheduler;
use App\Infrastructure\Tenancy\TenantWorkGuard;
use App\Jobs\GenerateTenantFoundationReport;
use DateTimeImmutable;
use Domain\Shared\Clock;
use Domain\Tenancy\OrganizationName;
use Domain\Tenancy\Scope;
use Domain\Tenancy\Tenant;
use Domain\Tenancy\TenantId;
use Domain\Tenancy\TenantRepository;
use Domain\Tenancy\TenantState;
use DomainException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Bus;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use InvalidArgumentException;
use RuntimeException;
use Tests\TestCase;

final class TenantInfrastructureIsolationTest extends TestCase
{
    use RefreshDatabase;

    private string $root;

    protected function setUp(): void
    {
        parent::setUp();
        $this->root=realpath(sys_get_temp_dir()).'/dea-report-test-'.bin2hex(random_bytes(12));
        $this->app->instance(TenantReportFiles::class,new TenantReportFiles(app(TenantWorkGuard::class),$this->root));
        $clock=$this->createStub(Clock::class);
        $clock->method('now')->willReturn($this->at());
        $this->app->instance(Clock::class,$clock);
        Bus::fake();
    }

    protected function tearDown(): void
    {
        if (isset($this->root) && is_dir($this->root)) File::deleteDirectory($this->root);
        parent::tearDown();
    }

    private function at(): DateTimeImmutable { return new DateTimeImmutable('2026-12-07T12:00:00Z'); }
    private function report(int $n=1): ReportId { return new ReportId('52345678-1234-4abc-8def-123456789ab'.$n); }

    private function tenant(int $n): Tenant
    {
        $r=app(TenantRepository::class);$p=Scope::platform();
        $t=Tenant::register($p,new TenantId('12345678-1234-4abc-8def-123456789ab'.$n),new OrganizationName('Cafe '.$n),$this->at());
        $r->insert($p,$t);$t=$t->transition($p,TenantState::Active,$this->at());$r->replace($p,$t,1);return $t;
    }

    private function denies(callable $operation,string $type): void
    {
        try { $operation(); } catch (DomainException|InvalidArgumentException|RuntimeException $e) { self::assertInstanceOf($type,$e);return; }
        self::fail('Unsafe infrastructure operation accepted.');
    }

    public function test_same_report_id_has_disjoint_cache_keys_and_private_files(): void
    {
        $a=$this->tenant(1)->snapshot()->id;$b=$this->tenant(2)->snapshot()->id;$report=$this->report();
        $cache=app(TenantReportCache::class);$files=app(TenantReportFiles::class);
        $files->write(Scope::tenant($a),$a,2,$report,'{"a":1}');
        $files->write(Scope::tenant($b),$b,2,$report,'{"b":2}');
        $cache->put(Scope::tenant($a),$a,2,$report,hash('sha256','{"a":1}'),7);
        $cache->put(Scope::tenant($b),$b,2,$report,hash('sha256','{"b":2}'),7);
        self::assertNotSame(TenantReportNamespace::cacheKey($a,2,$report),TenantReportNamespace::cacheKey($b,2,$report));
        self::assertSame('{"a":1}',$files->read(Scope::tenant($a),$a,2,$report));
        self::assertSame('{"b":2}',$files->read(Scope::tenant($b),$b,2,$report));
        self::assertSame(hash('sha256','{"a":1}'),$cache->get(Scope::tenant($a),$a,2,$report)['sha256']);
        $this->denies(fn()=>$files->read(Scope::tenant($a),$b,2,$report),DomainException::class);
        $this->denies(fn()=>$cache->get(Scope::tenant($a),$b,2,$report),DomainException::class);
        $this->denies(fn()=>$cache->get(Scope::platform(),$a,2,$report),DomainException::class);
        $cache->forget(Scope::tenant($a),$a,2,$report);
        self::assertNull($cache->get(Scope::tenant($a),$a,2,$report));
        self::assertSame(hash('sha256','{"b":2}'),$cache->get(Scope::tenant($b),$b,2,$report)['sha256']);
    }

    public function test_cache_poisoning_and_stale_revision_are_rejected(): void
    {
        $t=$this->tenant(1);$id=$t->snapshot()->id;$scope=Scope::tenant($id);$report=$this->report();$cache=app(TenantReportCache::class);
        $key=TenantReportNamespace::cacheKey($id,2,$report);
        Cache::store('database')->put($key,json_encode(['tenant_id'=>'foreign','tenant_revision'=>2,'report_id'=>$report->value,'sha256'=>str_repeat('a',64),'bytes'=>1]),300);
        self::assertNull($cache->get($scope,$id,2,$report));
        $cache->put($scope,$id,2,$report,str_repeat('a',64),1);
        $r=app(TenantRepository::class);$p=Scope::platform();$s=$t->transition($p,TenantState::Suspended,$this->at());$r->replace($p,$s,2);
        $this->denies(fn()=>$cache->get($scope,$id,2,$report),ContextDenied::class);
        $r->replace($p,$s->transition($p,TenantState::Active,$this->at()),3);
        $this->denies(fn()=>$cache->get($scope,$id,2,$report),ContextDenied::class);
        self::assertNull($cache->get($scope,$id,4,$report));
    }

    public function test_sequential_jobs_use_same_worker_without_context_leakage_and_are_idempotent(): void
    {
        $a=$this->tenant(1)->snapshot()->id;$b=$this->tenant(2)->snapshot()->id;$report=$this->report();$scheduler=app(TenantReportScheduler::class);$runner=app(TenantReportRunner::class);
        $scheduler->enqueue(Scope::tenant($a),$a,2,$report);
        $scheduler->enqueue(Scope::tenant($b),$b,2,$report);
        Bus::assertDispatched(GenerateTenantFoundationReport::class,fn($job)=>$job->tenantId===$a->value && $job->reportId===$report->value && $job->queue===TenantReportScheduler::QUEUE && $job->afterCommit===true);
        Bus::assertDispatched(GenerateTenantFoundationReport::class,fn($job)=>$job->tenantId===$b->value);
        $jobA=unserialize(serialize(new GenerateTenantFoundationReport($a->value,$report->value)));
        $jobA->handle($runner);
        (new GenerateTenantFoundationReport($b->value,$report->value))->handle($runner);
        $jobA->handle($runner);
        $files=app(TenantReportFiles::class);$metadata=app(TenantReportCache::class);
        foreach ([$a,$b] as $id) {
            $scope=Scope::tenant($id);$body=$files->read($scope,$id,2,$report);$row=DB::table('dea_report_jobs')->where('tenant_id',$id->value)->where('id',$report->value)->first();
            self::assertSame($id->value,json_decode($body,true)['tenant_id']);
            self::assertSame('completed',$row->state);
            self::assertSame(hash('sha256',$body),$row->sha256);
            self::assertSame($row->sha256,$metadata->get($scope,$id,2,$report)['sha256']);
        }
        self::assertSame(2,DB::table('dea_report_jobs')->count());
        $scheduler->enqueue(Scope::tenant($a),$a,2,$report);
        Bus::assertDispatchedTimes(GenerateTenantFoundationReport::class,2);
    }

    public function test_missing_or_stale_job_cannot_publish_artifacts(): void
    {
        $t=$this->tenant(1);$a=$t->snapshot()->id;$b=$this->tenant(2)->snapshot()->id;$report=$this->report();$scope=Scope::tenant($a);
        $scheduler=app(TenantReportScheduler::class);$runner=app(TenantReportRunner::class);
        $scheduler->enqueue($scope,$a,2,$report);
        $this->denies(fn()=>(new GenerateTenantFoundationReport($b->value,$report->value))->handle($runner),ContextDenied::class);
        $r=app(TenantRepository::class);$p=Scope::platform();$s=$t->transition($p,TenantState::Suspended,$this->at());$r->replace($p,$s,2);$r->replace($p,$s->transition($p,TenantState::Active,$this->at()),3);
        (new GenerateTenantFoundationReport($a->value,$report->value))->handle($runner);
        self::assertSame('rejected',DB::table('dea_report_jobs')->where('tenant_id',$a->value)->value('state'));
        self::assertFileDoesNotExist($this->root.'/'.TenantReportNamespace::path($a,2,$report));
        self::assertNull(app(TenantReportCache::class)->get($scope,$a,4,$report));
        $this->denies(fn()=>$scheduler->enqueue($scope,$a,4,$report),ContextDenied::class);
    }

    public function test_path_traversal_symlink_and_immutable_overwrite_are_denied(): void
    {
        $id=$this->tenant(1)->snapshot()->id;$scope=Scope::tenant($id);$report=$this->report();$files=app(TenantReportFiles::class);
        foreach (['../secret','/etc/passwd','a\\b','%2e%2e%2f','file://x',"a\0b",$report->value.'/..'] as $bad) $this->denies(fn()=>new ReportId($bad),InvalidArgumentException::class);
        $files->write($scope,$id,2,$report,'{}');
        $files->write($scope,$id,2,$report,'{}');
        $this->denies(fn()=>$files->write($scope,$id,2,$report,'{"overwrite":true}'),RuntimeException::class);
        $this->denies(fn()=>$files->write($scope,$id,2,$this->report(2),str_repeat('x',TenantReportFiles::MAX_BYTES+1)),RuntimeException::class);
        $alias=$this->root.'/'.TenantReportNamespace::path($id,2,$this->report(2));
        self::assertTrue(symlink($this->root.'/'.TenantReportNamespace::path($id,2,$report),$alias));
        $this->denies(fn()=>$files->read($scope,$id,2,$this->report(2)),RuntimeException::class);
        $this->denies(fn()=>$files->write($scope,$id,2,$this->report(2),'{}'),RuntimeException::class);
        unlink($alias);
        $other=$this->tenant(2)->snapshot()->id;
        $aliasDir=$this->root.'/v1/'.$other->value;
        self::assertTrue(symlink($this->root.'/v1/'.$id->value,$aliasDir));
        $this->denies(fn()=>$files->read(Scope::tenant($other),$other,2,$report),RuntimeException::class);
        unlink($aliasDir);
    }

    public function test_failed_file_publication_never_marks_job_complete(): void
    {
        $id=$this->tenant(1)->snapshot()->id;$scope=Scope::tenant($id);$report=$this->report();
        app(TenantReportScheduler::class)->enqueue($scope,$id,2,$report);
        app(TenantReportFiles::class)->write($scope,$id,2,$report,'{"conflicting":true}');
        $this->denies(fn()=>app(TenantReportRunner::class)->run($id,$report),RuntimeException::class);
        self::assertSame('pending',DB::table('dea_report_jobs')->where('tenant_id',$id->value)->value('state'));
        self::assertNull(app(TenantReportCache::class)->get($scope,$id,2,$report));
    }

    public function test_completed_report_reader_ignores_poisoned_cache_and_rejects_orphans_or_tampering(): void
    {
        $a=$this->tenant(1)->snapshot()->id;$b=$this->tenant(2)->snapshot()->id;$scope=Scope::tenant($a);$report=$this->report();
        $reader=app(CompletedTenantReportReader::class);
        $this->denies(fn()=>$reader->read($scope,$a,2,$report),ContextDenied::class);
        app(TenantReportScheduler::class)->enqueue($scope,$a,2,$report);
        $this->denies(fn()=>$reader->read($scope,$a,2,$report),ContextDenied::class);
        app(TenantReportRunner::class)->run($a,$report);
        $content=$reader->read($scope,$a,2,$report);
        app(TenantReportCache::class)->put($scope,$a,2,$report,str_repeat('b',64),strlen($content));
        self::assertSame($content,$reader->read($scope,$a,2,$report));
        $this->denies(fn()=>$reader->read(Scope::tenant($b),$b,2,$report),ContextDenied::class);
        $path=$this->root.'/'.TenantReportNamespace::path($a,2,$report);
        file_put_contents($path,str_repeat('x',strlen($content)));
        $this->denies(fn()=>$reader->read($scope,$a,2,$report),ContextDenied::class);
        $orphan=$this->report(2);
        app(TenantReportScheduler::class)->enqueue($scope,$a,2,$orphan);
        app(TenantReportFiles::class)->write($scope,$a,2,$orphan,'{}');
        $this->denies(fn()=>$reader->read($scope,$a,2,$orphan),ContextDenied::class);
    }
}
