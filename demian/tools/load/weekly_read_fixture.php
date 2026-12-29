<?php

declare(strict_types=1);

use App\Services\Arcade\CompetitionClock;
use Carbon\CarbonImmutable;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

if (PHP_SAPI !== 'cli' || getenv('APP_ENV') !== 'testing' || getenv('DB_CONNECTION') !== 'sqlite') {
    throw new RuntimeException('Run the isolated weekly read lab.');
}

$root = realpath((string) getenv('LARAVEL_STORAGE_PATH'));
$file = $root.'/weekly.sqlite';
if (! $root || ! preg_match('/^demian-weekly-[A-Za-z0-9]{6}$/D', basename($root))
    || dirname($root) !== realpath(sys_get_temp_dir()) || realpath($file) !== $file
    || filesize($file) !== 0 || getenv('DB_DATABASE') !== $file || getenv('DB_URL')) {
    throw new RuntimeException('Expected an empty, temporary SQLite database.');
}

require __DIR__.'/../../vendor/autoload.php';
$app = require __DIR__.'/../../bootstrap/app.php';
$kernel = $app->make(Kernel::class);
$kernel->bootstrap();
if (! $app->environment('testing') || $app->storagePath() !== $root
    || DB::connection()->getDriverName() !== 'sqlite' || DB::connection()->getDatabaseName() !== $file) {
    throw new RuntimeException('Unexpected application configuration.');
}
if ($kernel->call('migrate', ['--no-interaction' => true]) !== 0) {
    throw new RuntimeException('Could not prepare the disposable schema.');
}
$now = CarbonImmutable::now('UTC');
$period = CompetitionClock::periodKeys($now)[2];
$tokens = DB::transaction(static function () use ($now, $period): array {
    $tokens = [];
    for ($i = 0; $i < 200; $i++) {
        $id = (string) Str::uuid();
        $run = (string) Str::uuid();
        $token = bin2hex(random_bytes(32));
        $tokens[] = $token;
        DB::table('arcade_players')->insert([
            'id' => $id, 'display_name' => 'Lab '.($i + 1), 'token_hash' => hash('sha256', $token),
            'token_expires_at' => $now->addHour(), 'created_at' => $now, 'updated_at' => $now,
        ]);
        $score = ['player_id' => $id, 'game_id' => 'dino-run', 'score' => 1000 - $i, 'rules_version' => 'cafe-runner-v2'];
        DB::table('arcade_runs')->insert($score + [
            'id' => $run, 'request_id' => (string) Str::uuid(), 'character_slug' => $i % 2 ? 'helia' : 'hannaneh',
            'seed' => 127, 'track_width' => 420, 'status' => 'verified', 'ticks' => 120, 'passed' => 1,
            'replay_hash' => hash('sha256', $run), 'started_at' => $now, 'expires_at' => $now->addHour(),
            'completed_at' => $now, 'created_at' => $now, 'updated_at' => $now,
        ]);
        DB::table('arcade_leaderboard_entries')->insert($score + [
            'period_key' => $period, 'run_id' => $run, 'achieved_at' => $now,
        ]);
    }

    return $tokens;
});
echo json_encode(['period' => $period, 'tokens' => $tokens], JSON_THROW_ON_ERROR);
