<?php

declare(strict_types=1);

use App\Application\Tenancy\ContextDenied;
use App\Infrastructure\Tenancy\DatabaseSubscriptions;
use App\Infrastructure\Tenancy\DatabaseCommercialPlans;
use App\Infrastructure\Tenancy\DatabaseFeatureEntitlements;
use App\Infrastructure\Tenancy\DatabaseUsageMetering;
use App\Infrastructure\Tenancy\DatabaseBillingLedger;
use App\Infrastructure\Tenancy\DatabaseInvoices;
use Domain\Tenancy\Subscription\FeatureEntitlement;
use Tests\Support\Dea21Fixture as F;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;
use Illuminate\Support\Str;
use App\Application\Tenancy\HostName;
use App\Application\Tenancy\ProvisioningApproval;
use App\Application\Tenancy\ProvisioningPlan;
use App\Application\Tenancy\StaffSessionService;
use App\Application\Tenancy\TenantAdministration;
use App\Infrastructure\Tenancy\DatabaseIdentityProvisioner;
use App\Infrastructure\Tenancy\DatabaseTenantProvisioning;
use Domain\Shared\Clock;
use Domain\Tenancy\Branch\BranchId;
use Domain\Tenancy\OrganizationName;
use Domain\Tenancy\Scope;
use Domain\Tenancy\Staff\MembershipId;
use Domain\Tenancy\Staff\MembershipState;
use Domain\Tenancy\Staff\StaffId;
use Domain\Tenancy\Staff\StaffRole;
use Domain\Tenancy\TenantConcurrencyConflict;
use Domain\Tenancy\TenantId;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;

if (getenv('CI')!=='true' || getenv('APP_ENV')!=='testing' || getenv('DB_CONNECTION')!=='mysql' || getenv('DB_HOST')!=='127.0.0.1' || getenv('DB_DATABASE')!=='dea30_contention_test') exit(2);
require __DIR__.'/../../vendor/autoload.php';
$app=require __DIR__.'/../../bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();
if (DB::connection()->getDatabaseName()!=='dea30_contention_test') exit(2);

function requireTrue(bool $condition): void
{
    if (!$condition) throw new RuntimeException('Contention invariant failed.');
}
function uuid(int $kind,int $n): string { return $kind.'2345678-1234-4abc-8def-123456789ab'.$n; }

config(['demian-coupons.dea30_fixture_enabled'=>true]);
if (($argv[1]??'')==='worker') {
    try {
        $input=json_decode(stream_get_contents(STDIN),true,512,JSON_THROW_ON_ERROR);
        $barrier=$input['barrier'];
        if (!is_dir($barrier)) exit(2);
        touch($barrier.'/'.$input['slot'].'.ready');
        $deadline=microtime(true)+15;
        while (!file_exists($barrier.'/go')) {
            if (microtime(true)>$deadline) exit(3);
            usleep(10000);
            clearstatcache();
        }
        config(['demian-subscriptions.fixture_enabled'=>true,'demian-subscriptions.plans_fixture_enabled'=>true,'demian-subscriptions.entitlements_fixture_enabled'=>true,'demian-subscriptions.metering_fixture_enabled'=>true,'demian-subscriptions.ledger_fixture_enabled'=>true,'demian-subscriptions.invoice_fixture_enabled'=>true]);
        $invoices=app(DatabaseInvoices::class);$tenant=new TenantId($input['tenant']);
        $result=$input['action']==='finalize'?$invoices->finalize(Scope::platform(),$tenant,$input['request'],1,[$input['journal']]):$invoices->credit(Scope::platform(),$tenant,$input['request'],$input['original']);
        echo json_encode(['result'=>'accepted','document'=>$result['id'],'number'=>$result['number']],JSON_THROW_ON_ERROR);
    } catch (ContextDenied|TenantConcurrencyConflict) {
        echo '{"result":"denied"}';
    } catch (QueryException $e) {
        if (!in_array((int)($e->errorInfo[1]??0),[1205,1213],true)) exit(4);
        echo '{"result":"contention"}';
    }
    exit(0);
}

function race(array $inputs,int $accepted=1): array
{
    $dir=sys_get_temp_dir().'/dea30-race-'.bin2hex(random_bytes(12));
    requireTrue(mkdir($dir,0700));
    $processes=[];$results=[];
    try {
        foreach ($inputs as $i=>$input) {
            $pipes=[];
            $process=proc_open([PHP_BINARY,__FILE__,'worker'],[0=>['pipe','r'],1=>['pipe','w'],2=>['pipe','w']],$pipes);
            requireTrue(is_resource($process));
            $processes[]=[$process,$pipes];
            fwrite($pipes[0],json_encode($input+['barrier'=>$dir,'slot'=>(string)$i],JSON_THROW_ON_ERROR));
            fclose($pipes[0]);
        }
        $deadline=microtime(true)+15;
        while (!is_file($dir.'/0.ready') || !is_file($dir.'/1.ready')) {
            requireTrue(microtime(true)<$deadline);
            usleep(10000);clearstatcache();
        }
        requireTrue(touch($dir.'/go'));
        foreach ($processes as [$process,$pipes]) {
            stream_set_timeout($pipes[1],30);
            $out=stream_get_contents($pipes[1]);$timeout=stream_get_meta_data($pipes[1])['timed_out'];
            fclose($pipes[1]);fclose($pipes[2]);
            if ($timeout) proc_terminate($process);
            requireTrue(proc_close($process)===0 && !$timeout);
            $results[]=json_decode($out,true,512,JSON_THROW_ON_ERROR);
        }
        requireTrue(count(array_filter($results,fn($r)=>$r['result']==='accepted'))===$accepted);
        requireTrue(count(array_filter($results,fn($r)=>in_array($r['result'],['denied','contention'],true)))===2-$accepted);
        return $results;
    } finally {
        foreach ($processes as [$process,$pipes]) {
            foreach ($pipes as $pipe) if (is_resource($pipe)) fclose($pipe);
            if (is_resource($process)) { proc_terminate($process);proc_close($process); }
        }
        foreach (glob($dir.'/*')?:[] as $file) unlink($file);
        rmdir($dir);
    }
}
[$p,$owner]=F::tenant(1);
config(['demian-subscriptions.fixture_enabled'=>true,'demian-subscriptions.plans_fixture_enabled'=>true,'demian-subscriptions.entitlements_fixture_enabled'=>true,'demian-subscriptions.metering_fixture_enabled'=>true,'demian-subscriptions.ledger_fixture_enabled'=>true,'demian-subscriptions.invoice_fixture_enabled'=>true]);
$platform=Scope::platform();$s=app(DatabaseCommercialPlans::class);$m=app(DatabaseUsageMetering::class);$ledger=app(DatabaseBillingLedger::class);
app(DatabaseSubscriptions::class)->execute($platform,$p->tenantId,(string)Str::uuid(),'start_trial',0);
$s->publish($platform,'starter',0,'EUR',1000,'month');
app(DatabaseFeatureEntitlements::class)->publishPolicy($platform,'starter',1,['reports_read'=>true,'competition_manage'=>false,'staff_invite'=>false]);
$ledger->publishRate($platform,'starter',1,FeatureEntitlement::ReportsRead,3,2);
$s->assign($platform,$p->tenantId,(string)Str::uuid(),'starter',1,0,1);
$event=(string)Str::uuid();$m->record($p->host->value,$owner,FeatureEntitlement::ReportsRead,$event,3);
$invoices=app(DatabaseInvoices::class);
$invoices->publishProfile($platform,$p->tenantId,0,'Fixture issuer','Fixture customer','GB','FIXTURE-TAX','EUR',2000);
$journal=(string)Str::uuid();$ledger->postUsage($platform,$p->tenantId,$journal,$event);
$event2=(string)Str::uuid();$m->record($p->host->value,$owner,FeatureEntitlement::ReportsRead,$event2,2);
$journal2=(string)Str::uuid();$ledger->postUsage($platform,$p->tenantId,$journal2,$event2);
$input=['tenant'=>$p->tenantId->value,'action'=>'finalize','journal'=>$journal];
$request=(string)Str::uuid();
$duplicate=race([$input+['request'=>$request],$input+['request'=>$request]],2);
requireTrue($duplicate[0]['document']===$duplicate[1]['document'] && $duplicate[0]['number']===1);
$conflict=race([$input+['request'=>(string)Str::uuid()],$input+['request'=>(string)Str::uuid()]],0);
$other=['tenant'=>$p->tenantId->value,'action'=>'finalize','journal'=>$journal2];
$competing=race([$other+['request'=>(string)Str::uuid()],$other+['request'=>(string)Str::uuid()]]);
$reverse=['tenant'=>$p->tenantId->value,'action'=>'credit','original'=>$request];
$credits=race([$reverse+['request'=>(string)Str::uuid()],$reverse+['request'=>(string)Str::uuid()]]);
$totals=$invoices->reconcile(Scope::tenant($p->tenantId),$p->tenantId,$request);
requireTrue($totals['invoice_minor']===6 && $totals['credited_minor']===6 && $totals['net_minor']===0);
requireTrue(DB::table('dea_invoices')->orderBy('number')->pluck('number')->map(fn($n)=>(int)$n)->all()===[1,2,3]);
requireTrue(DB::table('dea_invoice_lines')->count()===3 && DB::table('dea_ledger_journals')->count()===3);
echo json_encode(['schema'=>1,'phase'=>'DEA-30','sourceSha'=>getenv('GITHUB_SHA'),'status'=>'passed','duplicateOutcomes'=>array_column($duplicate,'result'),'conflictOutcomes'=>array_column($conflict,'result'),'competingOutcomes'=>array_column($competing,'result'),'creditOutcomes'=>array_column($credits,'result'),'documents'=>3,'numbers'=>[1,2,3],'netMinor'=>0,'productionAuthorized'=>false],JSON_THROW_ON_ERROR|JSON_PRETTY_PRINT).PHP_EOL;
