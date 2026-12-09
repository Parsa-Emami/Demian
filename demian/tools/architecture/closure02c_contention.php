<?php

declare(strict_types=1);

use App\Application\Tenancy\ContextDenied;
use App\Infrastructure\Tenancy\NativeSettlement;
use Tests\Support\NativeSettlementFixture as N;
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

if (getenv('CI')!=='true' || getenv('APP_ENV')!=='testing' || getenv('DB_CONNECTION')!=='mysql' || getenv('DB_HOST')!=='127.0.0.1' || getenv('DB_DATABASE')!=='closure02c_contention_test') exit(2);
require __DIR__.'/../../vendor/autoload.php';
$app=require __DIR__.'/../../bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();
if (DB::connection()->getDatabaseName()!=='closure02c_contention_test') exit(2);

function requireTrue(bool $condition): void
{
    if (!$condition) throw new RuntimeException('Contention invariant failed.');
}
function uuid(int $kind,int $n): string { return $kind.'2345678-1234-4abc-8def-123456789ab'.$n; }

$clock=N::enable();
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
        $clock->at=new \DateTimeImmutable($input['at']);
        $service=app(NativeSettlement::class);
        $result=$input['action']==='seal'?$service->finalize($input['host'],$input['token'],$input['competition'],$input['branch']):$service->redeem($input['host'],$input['token'],$input['coupon'],$input['request'],2000,'IRR');
        echo json_encode(['result'=>'accepted','value'=>$result],JSON_THROW_ON_ERROR);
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
    $dir=sys_get_temp_dir().'/closure02c-race-'.bin2hex(random_bytes(12));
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
[, $cashier]=F::cashier($p,$owner,3,'checkout-1');
$data=$clock->seed($p,$owner);$clock->at=$data['end'];
$input=['action'=>'seal','host'=>$p->host->value,'token'=>$owner,'competition'=>$data['calendar'],'branch'=>$p->branchId->value,'at'=>$clock->at->format(DATE_ATOM)];
$seal=race([$input,$input],2);
requireTrue($seal[0]['value']===$seal[1]['value']);
requireTrue(DB::table('dea_native_seals')->count()===1 && DB::table('dea_native_coupons')->count()===1);
$coupon=DB::table('dea_native_coupons')->value('id');
$input=['action'=>'redeem','host'=>$p->host->value,'token'=>$cashier,'coupon'=>$coupon,'at'=>$clock->at->format(DATE_ATOM)];
$redemption=race([$input+['request'=>(string)Str::uuid()],$input+['request'=>(string)Str::uuid()]]);
requireTrue(count(array_filter($redemption,fn($r)=>$r['result']==='denied'))===1);
requireTrue(DB::table('dea_native_receipts')->count()===1);
$totals=app(NativeSettlement::class)->reconcile($p->host->value,$owner,$data['calendar']);
requireTrue($totals['redeemed_minor']===1000 && $totals['outstanding_minor']===0);
echo json_encode(['schema'=>1,'phase'=>'DEA-CLOSURE-02C','sourceSha'=>getenv('GITHUB_SHA'),'status'=>'passed','sealOutcomes'=>array_column($seal,'result'),'redemptionOutcomes'=>array_column($redemption,'result'),'receipts'=>1,'redeemedMinor'=>1000,'productionAuthorized'=>false],JSON_THROW_ON_ERROR|JSON_PRETTY_PRINT).PHP_EOL;
