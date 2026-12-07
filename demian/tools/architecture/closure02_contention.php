<?php

declare(strict_types=1);

use App\Application\Tenancy\ContextDenied;
use App\Infrastructure\Tenancy\DatabasePlayerBoundary;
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

if (getenv('CI')!=='true' || getenv('APP_ENV')!=='testing' || getenv('DB_CONNECTION')!=='mysql' || getenv('DB_HOST')!=='127.0.0.1' || getenv('DB_DATABASE')!=='closure02_contention_test') exit(2);
require __DIR__.'/../../vendor/autoload.php';
$app=require __DIR__.'/../../bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();
if (DB::connection()->getDatabaseName()!=='closure02_contention_test') exit(2);

function requireTrue(bool $condition): void
{
    if (!$condition) throw new RuntimeException('Contention invariant failed.');
}
function uuid(int $kind,int $n): string { return $kind.'2345678-1234-4abc-8def-123456789ab'.$n; }

config(['dea-player-boundary.fixture_enabled'=>true,'dea-legacy-boundary.enabled'=>true,'dea-legacy-boundary.hosts'=>['legacy.example.test']]);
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
        $service=app(DatabasePlayerBoundary::class);
        $result=$input['action']==='exchange'?$service->exchange($input['host'],$input['enrollment']):$service->checkIn($input['host'],$input['session'],$input['qr']);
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
    $dir=sys_get_temp_dir().'/closure02-race-'.bin2hex(random_bytes(12));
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
[$member,$legacy]=\Tests\Support\Dea23Fixture::player($p,1);
$s=app(DatabasePlayerBoundary::class);$host=$p->host->value;
$e=$s->enroll(Scope::platform(),$p->tenantId,$host,$member);
$input=['action'=>'exchange','host'=>$host,'enrollment'=>$e];
$login=race([$input,$input]);
requireTrue(count(array_filter($login,fn($r)=>$r['result']==='denied'))===1);
$session=array_values(array_filter($login,fn($r)=>$r['result']==='accepted'))[0]['value'];
requireTrue(DB::table('dea_player_sessions')->count()===1);
requireTrue(DB::table('dea_player_enrollments')->whereNotNull('closed_at')->count()===1);
$qr=$s->issueQr(Scope::platform(),$p->tenantId,$host,$session,$p->branchId->value);
$input=['action'=>'qr','host'=>$host,'session'=>$session,'qr'=>$qr];
$scan=race([$input,$input]);
requireTrue(count(array_filter($scan,fn($r)=>$r['result']==='denied'))===1);
requireTrue(DB::table('dea_player_qr_challenges')->whereNotNull('consumed_at')->count()===1);
echo json_encode(['schema'=>1,'phase'=>'DEA-CLOSURE-02','sourceSha'=>getenv('GITHUB_SHA'),'status'=>'passed','enrollmentOutcomes'=>array_column($login,'result'),'qrOutcomes'=>array_column($scan,'result'),'sessions'=>1,'consumedQr'=>1,'productionAuthorized'=>false],JSON_THROW_ON_ERROR|JSON_PRETTY_PRINT).PHP_EOL;
