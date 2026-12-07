<?php

declare(strict_types=1);

use App\Application\Tenancy\ContextDenied;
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

if (getenv('CI')!=='true' || getenv('APP_ENV')!=='testing' || getenv('DB_CONNECTION')!=='mysql' || getenv('DB_HOST')!=='127.0.0.1' || getenv('DB_DATABASE')!=='dea16_contention_test') exit(2);
require __DIR__.'/../../vendor/autoload.php';
$app=require __DIR__.'/../../bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();
if (DB::connection()->getDatabaseName()!=='dea16_contention_test') exit(2);

function requireTrue(bool $condition): void
{
    if (!$condition) throw new RuntimeException('Contention invariant failed.');
}
function uuid(int $kind,int $n): string { return $kind.'2345678-1234-4abc-8def-123456789ab'.$n; }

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
        if ($input['action']==='rotate') {
            $grant=app(StaffSessionService::class)->rotate($input['host'],$input['token']);
            echo json_encode(['result'=>'accepted','token'=>$grant->token()],JSON_THROW_ON_ERROR);
        } elseif ($input['action']==='remove') {
            app(TenantAdministration::class)->changeMembership($input['host'],$input['token'],new MembershipId($input['target']),MembershipState::Suspended,2);
            echo '{"result":"accepted"}';
        } else exit(2);
    } catch (ContextDenied|TenantConcurrencyConflict) {
        echo '{"result":"denied"}';
    } catch (QueryException $e) {
        if (!in_array((int)($e->errorInfo[1]??0),[1205,1213],true)) exit(4);
        echo '{"result":"contention"}';
    }
    exit(0);
}

function race(array $inputs): array
{
    $dir=sys_get_temp_dir().'/dea16-race-'.bin2hex(random_bytes(12));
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
        requireTrue(count(array_filter($results,fn($r)=>$r['result']==='accepted'))===1);
        requireTrue(count(array_filter($results,fn($r)=>in_array($r['result'],['denied','contention'],true)))===1);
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
$platform=Scope::platform();$host='contention.example.test';$password='Fixture-only-contention-2026';
$p=new ProvisioningPlan(new TenantId(uuid(1,1)),new OrganizationName('Contention fixture'),new StaffId(uuid(3,1)),new MembershipId(uuid(4,1)),new BranchId(uuid(2,1)),new OrganizationName('Branch'),new HostName($host));
$provision=app(DatabaseTenantProvisioning::class);$identity=app(DatabaseIdentityProvisioner::class);
$identity->createStaff($platform,$p->ownerId,'fixture.owner1',$password);
$provision->prepare($platform,$p);
$provision->activate($platform,$p,new ProvisioningApproval($p->tenantId,$p->host,$p->fingerprint(),str_repeat('a',64),app(Clock::class)->now()));
$sessions=app(StaffSessionService::class);$admin=app(TenantAdministration::class);
$old=$sessions->signIn($host,'fixture.owner1',$password,$p->ownerMembershipId)->token();
$input=['action'=>'rotate','host'=>$host,'token'=>$old];
$rotation=race([$input,$input]);
$winner=array_values(array_filter($rotation,fn($r)=>$r['result']==='accepted'))[0]['token'];
try { $sessions->authenticate($host,$old);throw new RuntimeException('Old token accepted.'); } catch (ContextDenied) {}
requireTrue($sessions->authenticate($host,$winner)->tenantId->equals($p->tenantId));
$second=new StaffId(uuid(3,2));$membership=new MembershipId(uuid(4,2));
$identity->createStaff($platform,$second,'fixture.owner2',$password);
$admin->invite($host,$winner,$membership,$second,StaffRole::OrganizationOwner,null);
$admin->changeMembership($host,$winner,$membership,MembershipState::Active,1);
$token2=$sessions->signIn($host,'fixture.owner2',$password,$membership)->token();
$owners=race([['action'=>'remove','host'=>$host,'token'=>$winner,'target'=>$membership->value],['action'=>'remove','host'=>$host,'token'=>$token2,'target'=>$p->ownerMembershipId->value]]);
requireTrue(DB::table('dea_staff_memberships')->where('tenant_id',$p->tenantId->value)->where('role','organization_owner')->where('state','active')->count()===1);
$record=['schema'=>1,'phase'=>'DEA-16','sourceSha'=>getenv('GITHUB_SHA')?:null,'environment'=>'disposable MySQL CI','rotation'=>array_column($rotation,'result'),'ownerRemoval'=>array_column($owners,'result'),'activeOwners'=>1,'productionAuthorized'=>false,'status'=>'passed'];
echo json_encode($record,JSON_THROW_ON_ERROR|JSON_PRETTY_PRINT).PHP_EOL;
