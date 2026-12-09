<?php
declare(strict_types=1);

use App\Application\Tenancy\HostName;
use App\Application\Tenancy\ProvisioningApproval;
use App\Application\Tenancy\ProvisioningPlan;
use App\Application\Tenancy\ReportId;
use App\Application\Tenancy\StaffSessionService;
use App\Application\Tenancy\ContextDenied;
use App\Infrastructure\Tenancy\AuthorizedTenantReports;
use App\Infrastructure\Tenancy\DatabaseIdentityProvisioner;
use App\Infrastructure\Tenancy\DatabaseTenantProvisioning;
use App\Infrastructure\Tenancy\TenantReportScheduler;
use Domain\Shared\Clock;
use Domain\Tenancy\Branch\BranchId;
use Domain\Tenancy\OrganizationName;
use Domain\Tenancy\Scope;
use Domain\Tenancy\Staff\MembershipId;
use Domain\Tenancy\Staff\StaffId;
use Domain\Tenancy\TenantId;
use Domain\Tenancy\TenantState;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Support\Facades\DB;

if (getenv('CI')!=='true' || getenv('APP_ENV')!=='testing' || getenv('DB_CONNECTION')!=='mysql' || getenv('DB_HOST')!=='127.0.0.1' || getenv('DB_DATABASE')!=='dea16_queue_test' || getenv('QUEUE_CONNECTION')!=='database') exit(2);
require __DIR__.'/../../vendor/autoload.php';
$app=require __DIR__.'/../../bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();
if (DB::connection()->getDatabaseName()!=='dea16_queue_test' || config('queue.default')!=='database' || config('queue.connections.database.table')!=='jobs') exit(2);
function check(bool $ok): void {if (!$ok) throw new RuntimeException('Queue recovery invariant failed.');}
function uid(int $kind,int $n): string {return $kind.'3456789-2345-4abc-8def-123456789ab'.$n;}
function plan(int $n): ProvisioningPlan {
    return new ProvisioningPlan(new TenantId(uid(1,$n)),new OrganizationName('Queue cafe '.$n),new StaffId(uid(3,$n)),new MembershipId(uid(4,$n)),new BranchId(uid(2,$n)),new OrganizationName('Branch'),new HostName('queue'.$n.'.example.test'));
}
$phase=$argv[1]??'';
$platform=Scope::platform();$reports=app(AuthorizedTenantReports::class);
$provision=app(DatabaseTenantProvisioning::class);$sessions=app(StaffSessionService::class);
$password='Fixture-only-queue-2026';
$report=new ReportId(uid(5,1));$stale=new ReportId(uid(5,2));
$a=plan(1);$b=plan(2);
if ($phase==='seed') {
    foreach ([$a,$b] as $i=>$p) {
        $login='fixture.queue'.($i+1);
        app(DatabaseIdentityProvisioner::class)->createStaff($platform,$p->ownerId,$login,$password);
        $provision->prepare($platform,$p);
        $provision->activate($platform,$p,new ProvisioningApproval($p->tenantId,$p->host,$p->fingerprint(),str_repeat('a',64),app(Clock::class)->now()));
        $token=$sessions->signIn($p->host->value,$login,$password,$p->ownerMembershipId)->token();
        $reports->schedule($p->host->value,$token,$p->tenantId,$report);
        $reports->schedule($p->host->value,$token,$p->tenantId,$report);
        if ($i===0) $reports->schedule($p->host->value,$token,$p->tenantId,$stale);
    }
    $provision->changeState($platform,$a,TenantState::Suspended,2);
    $provision->changeState($platform,$a,TenantState::Active,3);
    $q=DB::table('jobs')->where('queue',TenantReportScheduler::QUEUE);
    check((clone $q)->count()===5);
    // Simulate a worker reservation abandoned past retry_after. The real
    // database queue must recover it without duplicating the report.
    // The fourth queued job is tenant B's first report (still active).
    $reserved=(clone $q)->orderBy('id')->offset(3)->first();
    check($reserved!==null && (clone $q)->where('id',$reserved->id)->update(['attempts'=>1,'reserved_at'=>time()-120])===1);
    exit(0);
}
if ($phase==='after-two') {
    check(DB::table('jobs')->where('queue',TenantReportScheduler::QUEUE)->count()===3);
    check(DB::table('failed_jobs')->count()===0);
    exit(0);
}
if ($phase!=='verify') exit(2);
check(DB::table('jobs')->where('queue',TenantReportScheduler::QUEUE)->count()===0);
check(DB::table('failed_jobs')->count()===0);
check(DB::table('dea_report_jobs')->where('tenant_id',$a->tenantId->value)->where('state','rejected')->count()===2);
check(DB::table('dea_report_jobs')->where('tenant_id',$b->tenantId->value)->where('id',$report->value)->where('state','completed')->count()===1);
check(DB::table('dea_report_jobs')->count()===3);
$token=$sessions->signIn($b->host->value,'fixture.queue2',$password,$b->ownerMembershipId)->token();
$body=json_decode($reports->read($b->host->value,$token,$b->tenantId,$report),true,32,JSON_THROW_ON_ERROR);
check($body['tenant_id']===$b->tenantId->value && $body['report_id']===$report->value);
try {$reports->read($b->host->value,$token,$a->tenantId,$report);throw new RuntimeException('Foreign report accepted.');} catch (ContextDenied) {}
echo json_encode(['schema'=>1,'phase'=>'DEA-16','sourceSha'=>getenv('GITHUB_SHA')?:null,'environment'=>'disposable MySQL database queue','status'=>'passed','independentOnceWorkers'=>2,'completed'=>1,'staleRejected'=>2,'failedJobs'=>0,'queueRemaining'=>0,'productionAuthorized'=>false],JSON_THROW_ON_ERROR|JSON_PRETTY_PRINT).PHP_EOL;
