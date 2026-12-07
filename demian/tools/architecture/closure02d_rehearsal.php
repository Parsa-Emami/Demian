<?php
declare(strict_types=1);

use App\Application\Tenancy\LegacyCutoverManifest;
use App\Infrastructure\Tenancy\DatabaseLegacyMigration;
use App\Infrastructure\Tenancy\LegacyCutoverRehearsal;
use App\Infrastructure\Tenancy\LegacySourceInventory;
use Domain\Shared\Clock;
use Domain\Tenancy\OrganizationName;
use Domain\Tenancy\Scope;
use Domain\Tenancy\Tenant;
use Domain\Tenancy\TenantId;
use Domain\Tenancy\TenantRepository;
use Domain\Tenancy\TenantState;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Support\Facades\DB;

$database=getenv('DB_DATABASE');
$key=getenv('DEA_REHEARSAL_KEY');
if (getenv('CI')!=='true' || getenv('APP_ENV')!=='testing' || getenv('DB_CONNECTION')!=='mysql' || getenv('DB_HOST')!=='127.0.0.1' || !in_array($database,['dea02d_source_test','dea02d_restore_test'],true) || !is_string($key) || strlen($key)<32) exit(2);
require __DIR__.'/../../vendor/autoload.php';
$app=require __DIR__.'/../../bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();
if (DB::connection()->getDatabaseName()!==$database) exit(2);
function check(bool $ok): void {if (!$ok) throw new RuntimeException('Cutover rehearsal invariant failed.');}
function comparable(array $tables): array {
    // Schema metadata can contain the schema name. Compare data and key structure
    // here; the shell separately compares all SHOW CREATE TABLE statements.
    foreach ($tables as &$table) unset($table['schema']);
    unset($table);
    return $tables;
}
// Laravel's console exception renderer can otherwise contaminate an inventory
// stdout stream. Explicitly exit nonzero and emit only safe diagnostic metadata.
set_exception_handler(static function(\Throwable $e): void {
    fwrite(STDERR,'Cutover lab failed: '.get_class($e).PHP_EOL);
    if ($e instanceof \RuntimeException && in_array($e->getMessage(),['Legacy table inventory differs from approved registry.','Cutover rehearsal invariant failed.','Noninteger monetary value.','Invalid legacy currency.'],true)) fwrite(STDERR,$e->getMessage().PHP_EOL);
    exit(3);
});
$platform=Scope::platform();$migration=app(DatabaseLegacyMigration::class);
$phase=$argv[1]??'';
if ($phase==='inventory') {
    echo LegacySourceInventory::encode(comparable($migration->dryRun($platform,$key)['tables']));
    exit(0);
}
if ($phase!=='map' || $database!=='dea02d_restore_test' || getenv('DB_USERNAME')!=='root') exit(2);
$backup=getenv('DEA_BACKUP_EVIDENCE');$fence=getenv('DEA_FENCE_EVIDENCE');
check(is_string($backup) && is_string($fence));
$source=json_decode(stream_get_contents(STDIN),true,512,JSON_THROW_ON_ERROR);
$snapshot=$migration->dryRun($platform,$key);
check($source===comparable($snapshot['tables']));
check($source['arcade_coupon_redemptions']['money']['discount_minor:IRR']==='1000');
check($source['arcade_coupon_redemptions']['money']['discount_minor:USD']==='10');
check($source['arcade_referral_costs']['money']['spend_irr:IRR']==='300');
check($source['arcade_replays']['count']===1);
config(['dea-cutover.rehearsal_enabled'=>true]);
$at=app(Clock::class)->now();
$repo=app(TenantRepository::class);
$t=Tenant::register($platform,new TenantId('12345678-1234-4abc-8def-123456789ab1'),new OrganizationName('Cutover fixture'),$at);
$repo->insert($platform,$t);$active=$t->transition($platform,TenantState::Active,$at);$repo->replace($platform,$active,1);
$suspended=$active->transition($platform,TenantState::Suspended,$at);$repo->replace($platform,$suspended,2);
$decl=[];
foreach ($snapshot['tables'] as $table=>$data) $decl[$table]=['tenant_id'=>$t->snapshot()->id->value,'count'=>$data['count'],'chain'=>$data['chain'],'evidence'=>hash('sha256','fixture-ownership|'.$table),'disposition'=>'preserve_source_and_index'];
$m=new LegacyCutoverManifest($t->snapshot()->id,$suspended->snapshot()->revision,$snapshot['digest'],hash('sha256','fixture-only-ownership'),$backup,$fence,hash('sha256',LegacySourceInventory::encode(array_column($snapshot['tables'],'money'))),$decl);
$s=app(LegacyCutoverRehearsal::class);$s->dryRun($platform,$m,$key);$s->prepare($platform,$m,$key);
check(!$s->batch($platform,$m,'arcade_referral_costs',1,$key));
// Restart the service, retaining the committed checkpoint.
$s=app(LegacyCutoverRehearsal::class);
foreach (LegacySourceInventory::TABLES as $table) while (!$s->batch($platform,$m,$table,2,$key)) {}
$a=$s->reconcile($platform,$m,$key);check($a===$s->reconcile($platform,$m,$key));
check($a['cutover_ready']===false && $a['production_authorized']===false);
check(comparable($migration->dryRun($platform,$key)['tables'])===$source);
check(DB::table('dea_legacy_row_ownership')->count()===$a['rows']);
check(DB::table('dea_tenants')->where('id',$m->tenant->value)->value('state')==='suspended');
echo json_encode(['schema'=>1,'phase'=>'DEA-CLOSURE-02D','sourceSha'=>getenv('GITHUB_SHA'),'status'=>'passed','tables'=>count($source),'mappedRows'=>$a['rows'],'resumeVerified'=>true,'repeatedReconciliation'=>true,'sourcePreserved'=>true,'twoCurrencyTotalsVerified'=>true,'productionAuthorized'=>false],JSON_THROW_ON_ERROR|JSON_PRETTY_PRINT).PHP_EOL;
