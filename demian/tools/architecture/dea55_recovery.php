<?php
declare(strict_types=1);
use App\Application\Tenancy\StaffSessionService;
use App\Infrastructure\Tenancy\DatabaseAnalyticsEvents;
use App\Infrastructure\Tenancy\DatabaseAuditIntegrity;
use App\Infrastructure\Tenancy\DatabaseBillingLedger;
use App\Infrastructure\Tenancy\DatabaseCommercialPlans;
use App\Infrastructure\Tenancy\DatabaseFeatureEntitlements;
use App\Infrastructure\Tenancy\DatabaseInvoices;
use App\Infrastructure\Tenancy\DatabasePlayerBoundary;
use App\Infrastructure\Tenancy\DatabaseSubscriptions;
use App\Infrastructure\Tenancy\DatabaseUsageMetering;
use App\Infrastructure\Tenancy\NativeSettlement;
use App\Infrastructure\Tenancy\OperationalCertification;
use App\Infrastructure\Tenancy\TenantRows;
use Domain\Tenancy\Scope;
use Domain\Tenancy\TenantId;
use Domain\Tenancy\Staff\MembershipId;
use Domain\Tenancy\Subscription\FeatureEntitlement as Feature;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\Support\Dea21Fixture as F;
use Tests\Support\NativeSettlementFixture as N;

$db=getenv('DB_DATABASE');$mode=$argv[1]??'';
if (getenv('CI')!=='true'||getenv('APP_ENV')!=='testing'||getenv('DB_CONNECTION')!=='mysql'||getenv('DB_HOST')!=='127.0.0.1'||getenv('DB_USERNAME')!=='root'||!in_array($db,['dea55_source_test','dea55_restore_test'],true)||!preg_match('/\A[a-f0-9]{40}\z/D',getenv('GITHUB_SHA')?:'')) exit(2);
set_exception_handler(static function(Throwable $e): void {fwrite(STDERR,'Recovery lab failed: '.get_class($e).PHP_EOL);exit(3);});
require __DIR__.'/../../vendor/autoload.php';
$app=require __DIR__.'/../../bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();
if (DB::connection()->getDatabaseName()!==$db) exit(2);
function check(bool $condition): void {if (!$condition) throw new RuntimeException('Recovery invariant failed.');}
function recoveryKey(string $name): string {
    $key=getenv($name);
    check(is_string($key)&&preg_match('/\A[a-f0-9]{64}\z/D',$key)===1);
    return $key;
}
function inventory(): array {
    $registered=json_decode(file_get_contents(__DIR__.'/../../docs/enterprise-architecture/table-ownership.json'),true,64,JSON_THROW_ON_ERROR)['tables'];
    $tables=array_keys($registered);sort($tables,SORT_STRING);
    $actual=DB::select("SELECT TABLE_NAME AS name FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE' ORDER BY TABLE_NAME");
    $names=array_column($actual,'name');sort($names,SORT_STRING);check($tables===$names);
    $key=hex2bin(recoveryKey('DEA55_INVENTORY_KEY'));$result=[];
    foreach ($tables as $table) {
        check(preg_match('/\A[a-z0-9_]+\z/D',$table)===1);
        $columns=DB::select('SELECT COLUMN_NAME AS name,COLUMN_TYPE AS type,IS_NULLABLE AS nullable,COLUMN_DEFAULT AS default_value,EXTRA AS extra,COLLATION_NAME AS collation_name FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? ORDER BY ORDINAL_POSITION',[$table]);
        $rows=DB::table($table)->limit(1001)->get();check($rows->count()<=1000);
        $hashes=[];
        foreach ($rows as $row) {$v=(array)$row;ksort($v,SORT_STRING);$hashes[]=hash_hmac('sha256',serialize($v),$key);}
        sort($hashes,SORT_STRING);
        $result[$table]=['rows'=>count($hashes),'digest'=>hash_hmac('sha256',serialize([$table,$columns,$hashes]),$key)];
    }
    return $result;
}
function finance($p,string $owner,string $code,string $currency): void {
    $platform=Scope::platform();$tenant=$p->tenantId;
    app(DatabaseSubscriptions::class)->execute($platform,$tenant,(string)Str::uuid(),'start_trial',0);
    app(DatabaseCommercialPlans::class)->publish($platform,$code,0,$currency,1000,'month');
    app(DatabaseFeatureEntitlements::class)->publishPolicy($platform,$code,1,['reports_read'=>true,'competition_manage'=>false,'staff_invite'=>false]);
    app(DatabaseBillingLedger::class)->publishRate($platform,$code,1,Feature::ReportsRead,3,2);
    app(DatabaseCommercialPlans::class)->assign($platform,$tenant,(string)Str::uuid(),$code,1,0,1);
    app(DatabaseInvoices::class)->publishProfile($platform,$tenant,0,'Fixture issuer','Fixture customer','GB','FIXTURE-TAX',$currency,2000);
    $event=(string)Str::uuid();$journal=(string)Str::uuid();
    app(DatabaseUsageMetering::class)->record($p->host->value,$owner,Feature::ReportsRead,$event,3);
    app(DatabaseBillingLedger::class)->postUsage($platform,$tenant,$journal,$event);
    app(DatabaseInvoices::class)->finalize($platform,$tenant,(string)Str::uuid(),1,[$journal]);
}
$clock=N::enable();F::enable();
config(['dea-privacy.fixture_enabled'=>true,'dea-audit-integrity.fixture_enabled'=>true,'dea-audit-integrity.fixture_key'=>recoveryKey('DEA55_AUDIT_KEY'),'dea-analytics-events.fixture_enabled'=>true,'dea-analytics-events.fixture_key'=>recoveryKey('DEA55_ANALYTICS_KEY'),'dea-operational-certification.fixture_enabled'=>true]);
function billing(): void {
    config(['demian-subscriptions.fixture_enabled'=>true,'demian-subscriptions.plans_fixture_enabled'=>true,'demian-subscriptions.entitlements_fixture_enabled'=>true,'demian-subscriptions.metering_fixture_enabled'=>true,'demian-subscriptions.ledger_fixture_enabled'=>true,'demian-subscriptions.invoice_fixture_enabled'=>true]);
}
$audit=app(DatabaseAuditIntegrity::class);$cert=app(OperationalCertification::class);
if ($mode==='seed'&&$db==='dea55_source_test') {
    [$a,$oa]=F::tenant(1);[$b,$ob]=F::tenant(2);[, $cashier]=F::cashier($a,$oa,3,'checkout-1');
    $d=$clock->seed($a,$oa);$clock->at=$d['end'];
    $s=app(NativeSettlement::class);$s->finalize($a->host->value,$oa,$d['calendar'],$a->branchId->value);
    $coupon=DB::table('dea_native_coupons')->where('tenant_id',$a->tenantId->value)->value('id');
    $s->redeem($a->host->value,$cashier,$coupon,(string)Str::uuid(),2500,'IRR');
    $p=app(DatabasePlayerBoundary::class);$p->privacyHold($a->host->value,$oa,F::PASSWORD,$d['member'],(string)Str::uuid(),'financial_dispute');
    billing();finance($a,$oa,'recovery-eur','EUR');finance($b,$ob,'recovery-jpy','JPY');
    $reports=[$cert->inspect($a->host->value,$oa),$cert->inspect($b->host->value,$ob)];
    check($reports[0]['financial_items_closed']&&$reports[1]['financial_items_closed']);
    check($reports[0]['rewards_by_currency']['IRR']['redeemed_minor']==='1000');
    check(array_keys($reports[0]['usage_by_currency'])===['EUR']&&array_keys($reports[1]['usage_by_currency'])===['JPY']);
    $anchors=[$audit->capture(Scope::tenant($a->tenantId))['checkpoint'],$audit->capture(Scope::tenant($b->tenantId))['checkpoint'],$audit->capture(Scope::platform())['checkpoint']];
    echo json_encode(['schema'=>1,'source_sha'=>getenv('GITHUB_SHA'),'clock'=>TenantRows::stamp($clock->at),'inventory'=>inventory(),'anchors'=>$anchors,'reports'=>$reports],JSON_THROW_ON_ERROR);
    exit;
}
if (!in_array($mode,['compare','restore'],true)||($mode==='compare'&&$db!=='dea55_source_test')||($mode==='restore'&&$db!=='dea55_restore_test')) exit(2);
$expected=json_decode(stream_get_contents(STDIN,4194305),true,64,JSON_THROW_ON_ERROR);
check($expected['schema']===1&&$expected['source_sha']===getenv('GITHUB_SHA')&&$expected['inventory']===inventory());
if ($mode==='compare') exit;
$clock->at=TenantRows::parseTimestamp($expected['clock']);billing();
$ids=[new TenantId(F::id(1,1)),new TenantId(F::id(1,2))];
$scopes=[Scope::tenant($ids[0]),Scope::tenant($ids[1]),Scope::platform()];
foreach ($scopes as $i=>$scope) { $report=$audit->inspect($scope,$expected['anchors'][$i]);check($report['external_anchor_verified']&&$report['status']==='checkpoint_prefix_intact');}
$tokens=[];$hosts=[];
foreach ($ids as $i=>$tenant) {
    $n=$i+1;$hosts[$i]='checkout'.$n.'.example.test';
    $tokens[$i]=app(StaffSessionService::class)->signIn($hosts[$i],'fixture.dea21.owner'.$n,F::PASSWORD,new MembershipId(F::id(4,1)))->token();
    check($cert->inspect($hosts[$i],$tokens[$i])===$expected['reports'][$i]);
}
$denied=false;try {$cert->inspect($hosts[0],$tokens[1]);} catch (DomainException) {$denied=true;}check($denied);
check(DB::table('dea_privacy_holds')->where('tenant_id',$ids[0]->value)->whereNull('released_at')->count()===1);
$denied=false;try {app(DatabaseAnalyticsEvents::class)->purge($scopes[0],$ids[0]);} catch (DomainException) {$denied=true;}check($denied);
echo json_encode(['schema'=>1,'phase'=>'DEA-55','sourceSha'=>getenv('GITHUB_SHA'),'status'=>'passed','tables'=>count($expected['inventory']),'tenantCount'=>2,'allTableRowsMatched'=>true,'columnMetadataMatched'=>true,'financialReconciliationPassed'=>true,'externalAnchorSimulationPassed'=>true,'crossTenantDenied'=>true,'legalHoldPreserved'=>true,'productionAuthorized'=>false,'offsiteVerified'=>false,'pitrVerified'=>false,'productionRpoVerified'=>false,'productionRtoVerified'=>false],JSON_THROW_ON_ERROR);
