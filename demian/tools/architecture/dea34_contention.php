<?php

declare(strict_types=1);

use App\Application\Tenancy\ContextDenied;
use App\Infrastructure\Tenancy\DatabaseSubscriptions;
use App\Infrastructure\Tenancy\DatabaseCommercialPlans;
use App\Infrastructure\Tenancy\DatabaseFeatureEntitlements;
use App\Infrastructure\Tenancy\DatabaseUsageMetering;
use App\Infrastructure\Tenancy\DatabaseBillingLedger;
use App\Infrastructure\Tenancy\DatabaseInvoices;
use App\Infrastructure\Tenancy\DatabasePaymentIntents;
use App\Infrastructure\Tenancy\DatabasePaymentWebhooks;
use App\Infrastructure\Tenancy\Payments\SandboxPaymentProvider;
use App\Infrastructure\Tenancy\Payments\LocalSandboxTransport;
use App\Infrastructure\Tenancy\DatabaseSubscriptionLifecycle;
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

if (getenv('CI')!=='true' || getenv('APP_ENV')!=='testing' || getenv('DB_CONNECTION')!=='mysql' || getenv('DB_HOST')!=='127.0.0.1' || getenv('DB_DATABASE')!=='dea34_contention_test') exit(2);
require __DIR__.'/../../vendor/autoload.php';
$app=require __DIR__.'/../../bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();
if (DB::connection()->getDatabaseName()!=='dea34_contention_test') exit(2);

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
        config(['demian-subscriptions.fixture_enabled'=>true,'demian-subscriptions.plans_fixture_enabled'=>true,'demian-subscriptions.entitlements_fixture_enabled'=>true,'demian-subscriptions.metering_fixture_enabled'=>true,'demian-subscriptions.ledger_fixture_enabled'=>true,'demian-subscriptions.invoice_fixture_enabled'=>true,'dea-payments.fixture_enabled'=>true,'dea-payments.webhook_fixture_enabled'=>true,'demian-subscriptions.lifecycle_fixture_enabled'=>true]);
        $tenant=new TenantId($input['tenant']);$p=Scope::platform();
        if ($input['action']==='payment') {
            $result=app(DatabasePaymentIntents::class)->submit($p,$tenant,$input['request'],$input['invoice'],new SandboxPaymentProvider(new LocalSandboxTransport()));
            echo json_encode(['result'=>'accepted','id'=>$result['id'],'state'=>$result['state']],JSON_THROW_ON_ERROR);
        } elseif ($input['action']==='webhook') {
            $key=hex2bin($input['key']);$raw=$input['raw'];$time=(string)app(Clock::class)->now()->getTimestamp();
            $sig=hash_hmac('sha256','sandbox-v1.current.'.$time.'.'.$raw,$key);
            $result=app(DatabasePaymentWebhooks::class)->ingest($p,$tenant,$raw,$time,'current',$sig,['current'=>$key]);
            echo json_encode(['result'=>'accepted','duplicate'=>$result['duplicate']],JSON_THROW_ON_ERROR);
        } elseif ($input['action']==='lifecycle') {
            $result=app(DatabaseSubscriptionLifecycle::class)->execute($p,$tenant,$input['request'],'activate',0,1,1);
            echo json_encode(['result'=>'accepted','id'=>$result['request_id'],'revision'=>$result['revision']],JSON_THROW_ON_ERROR);
        } else {exit(2);}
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
    $dir=sys_get_temp_dir().'/dea34-race-'.bin2hex(random_bytes(12));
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
config(['demian-subscriptions.fixture_enabled'=>true,'demian-subscriptions.plans_fixture_enabled'=>true,'demian-subscriptions.entitlements_fixture_enabled'=>true,'demian-subscriptions.metering_fixture_enabled'=>true,'demian-subscriptions.ledger_fixture_enabled'=>true,'demian-subscriptions.invoice_fixture_enabled'=>true,'dea-payments.fixture_enabled'=>true,'dea-payments.webhook_fixture_enabled'=>true,'demian-subscriptions.lifecycle_fixture_enabled'=>true]);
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
$invoice=(string)Str::uuid();$doc=$invoices->finalize($platform,$p->tenantId,$invoice,1,[$journal]);
$invoice2=(string)Str::uuid();$doc2=$invoices->finalize($platform,$p->tenantId,$invoice2,1,[$journal2]);
$id=(string)Str::uuid();$input=['tenant'=>$p->tenantId->value,'action'=>'payment','invoice'=>$invoice];
$duplicate=race([$input+['request'=>$id],$input+['request'=>$id]],2);
requireTrue($duplicate[0]['id']===$id && $duplicate[1]['id']===$id);
$other=['tenant'=>$p->tenantId->value,'action'=>'payment','invoice'=>$invoice2];
$competing=race([$other+['request'=>(string)Str::uuid()],$other+['request'=>(string)Str::uuid()]]);
requireTrue(DB::table('dea_payment_intents')->count()===2);
$payment=app(DatabasePaymentIntents::class)->read(Scope::tenant($p->tenantId),$p->tenantId,$id);
requireTrue($payment['state']==='accepted' && $payment['settled']===false);
$row=DB::table('dea_payment_intents')->where('tenant_id',$p->tenantId->value)->where('id',$id)->first();
$raw=json_encode(['event_id'=>'evt_'.bin2hex(random_bytes(16)),'provider_key'=>$row->provider_key,'amount_minor'=>$doc['total_minor'],'currency'=>$doc['currency'],'sequence'=>1,'status'=>'accepted','reference'=>'sbx_'.hash('sha256','sandbox:v1:'.$row->provider_key.':'.$doc['total_minor'].':'.$doc['currency'])],JSON_THROW_ON_ERROR|JSON_UNESCAPED_SLASHES);
$event=['tenant'=>$p->tenantId->value,'action'=>'webhook','raw'=>$raw,'key'=>bin2hex(random_bytes(32))];
$webhooks=race([$event,$event],2);
requireTrue(count(array_filter($webhooks,fn($v)=>$v['duplicate']===true))===1);
requireTrue(DB::table('dea_payment_webhook_events')->count()===1 && DB::table('dea_payment_webhook_outbox')->count()===1);
$life=['tenant'=>$p->tenantId->value,'action'=>'lifecycle'];
$lifecycle=race([$life+['request'=>(string)Str::uuid()],$life+['request'=>(string)Str::uuid()]]);
requireTrue(DB::table('dea_subscription_lifecycle_commands')->count()===1);
requireTrue(DB::table('dea_ledger_journals')->count()===2 && DB::table('dea_invoices')->count()===2);
echo json_encode(['schema'=>1,'phase'=>'DEA-34','sourceSha'=>getenv('GITHUB_SHA'),'status'=>'passed','paymentDuplicate'=>array_column($duplicate,'result'),'paymentCompeting'=>array_column($competing,'result'),'webhookDuplicates'=>array_column($webhooks,'duplicate'),'lifecycleCompeting'=>array_column($lifecycle,'result'),'intents'=>2,'webhooks'=>1,'outbox'=>1,'lifecycleCommands'=>1,'productionAuthorized'=>false],JSON_THROW_ON_ERROR|JSON_PRETTY_PRINT).PHP_EOL;
