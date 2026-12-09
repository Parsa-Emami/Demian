<?php
declare(strict_types=1);
use App\Infrastructure\Tenancy\DatabasePlayerBoundary;
use App\Infrastructure\Tenancy\DatabaseTenantCompetitions;
use App\Services\Arcade\RunnerReplayVerifier;
use Domain\Shared\Clock;
use Illuminate\Contracts\Console\Kernel as ConsoleKernel;
use Illuminate\Contracts\Http\Kernel as HttpKernel;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\Support\Dea21Fixture as F;

$db=getenv('DB_DATABASE');
if (getenv('CI')!=='true'||getenv('APP_ENV')!=='testing'||getenv('DB_CONNECTION')!=='sqlite'||getenv('DB_URL')||!is_string($db)||!is_file($db)||realpath($db)!==$db||dirname(dirname($db))!==realpath(sys_get_temp_dir())||!str_starts_with(basename(dirname($db)),'dea02e-browser-')||basename($db)!=='database.sqlite') exit(2);
require __DIR__.'/../../vendor/autoload.php';
$app=require __DIR__.'/../../bootstrap/app.php';
if (PHP_SAPI==='cli-server') {
    $path=parse_url($_SERVER['REQUEST_URI']??'',PHP_URL_PATH);
    if (($_SERVER['REMOTE_ADDR']??'')!=='127.0.0.1'||!is_string($path)||!preg_match('~\A(?:/_dea-native(?:/(?:client\.mjs|page\.mjs|page\.css|runner\.mjs|locale\.mjs|manifest\.webmanifest|icon-192\.png|icon-512\.png))?|/api/v1/native/(?:player|staff)/[a-z-]{1,32})\z~D',$path)) {http_response_code(404);return;}
    $app->make(HttpKernel::class)->bootstrap();
} else $app->make(ConsoleKernel::class)->bootstrap();
if (DB::connection()->getDatabaseName()!==$db) exit(2);
config(['dea-native-runtime.fixture_enabled'=>true,'dea-native-plane.fixture_enabled'=>true,'dea-native-settlement.fixture_enabled'=>true,'dea-player-boundary.fixture_enabled'=>true,'dea-legacy-boundary.enabled'=>true,'dea-legacy-boundary.hosts'=>['legacy.example.test'],'demian-coupons.dea23_fixture_enabled'=>true]);
if (PHP_SAPI==='cli-server') {$app->handleRequest(Request::capture());return;}
if (PHP_SAPI!=='cli') exit(2);
if (($argv[1]??'')==='seed') {
    $out=[];$clock=app(Clock::class);
    foreach ([1,2] as $n) {
        [$p,$owner]=F::tenant($n);$host=$p->host->value;
        $registration=app(DatabasePlayerBoundary::class)->registerPlayer($host,$owner,F::PASSWORD);
        $id=(string)Str::uuid();$at=$clock->now();
        app(DatabaseTenantCompetitions::class)->create($host,$owner,$id,'dino-run',app(RunnerReplayVerifier::class)->versionAt($at),$at->modify('-5 minutes'),$at->modify('+1 hour'),'IRR',1000,1000);
        $out[]=['host'=>$host,'tenant'=>$p->tenantId->value,'enrollment'=>$registration['enrollment'],'competition'=>$id];
    }
    echo json_encode($out,JSON_THROW_ON_ERROR);return;
}
if (($argv[1]??'')==='verify') {
    $rows=DB::table('dea_native_runs')->orderBy('tenant_id')->get(['tenant_id','competition_id','state','score']);
    if ($rows->count()!==2||DB::table('dea_native_replays')->count()!==2||DB::table('arcade_runs')->exists()||DB::table('arcade_replays')->exists()||DB::table('arcade_players')->exists()||DB::table('arcade_coupons')->exists()) exit(3);
    foreach ($rows as $row) if ($row->state!=='verified') exit(3);
    echo json_encode($rows,JSON_THROW_ON_ERROR);return;
}
exit(2);
