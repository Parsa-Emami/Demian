<?php

namespace App\Infrastructure\Analytics;

use App\Application\Analytics\RetentionReader;
use App\Application\Analytics\RetentionRows;
use Carbon\CarbonImmutable;
use DateTimeImmutable;
use Illuminate\Support\Facades\DB;

final class DatabaseRetentionReader implements RetentionReader
{
    public function read(DateTimeImmutable $cutoff, int $days, bool $strictEvidence): RetentionRows
    {
        $today = CarbonImmutable::instance($cutoff);
        $rows = []; $truncated = false;
        $players = DB::table('arcade_players')->select(['id', 'created_at'])
            ->where('created_at', '>=', $today->subDays($days)->utc())
            ->where('created_at', '<', $today->utc())->orderBy('id')->limit(10001)->get();
        if ($players->count() > 10000) $truncated = true;
        foreach ($players->take(10000)->chunk(100) as $batch) {
            $query = DB::table('arcade_runs')->select(['player_id', 'started_at'])->where('status', 'verified')
                ->whereIn('player_id', $batch->pluck('id'))->where('started_at', '>=', $today->subDays($days)->utc())
                ->where('started_at', '<', $today->utc());
            if ($strictEvidence) $query->whereNotNull('replay_hash')->whereNotNull('completed_at')
                ->where('completed_at','<',$today->utc());
            $runs = $query->orderBy('id')->limit(20001)->get();
            if ($runs->count() > 20000) { $truncated = true; break; }
            $active = [];
            foreach ($runs as $run) $active[$run->player_id][CarbonImmutable::parse($run->started_at, 'UTC')->setTimezone('Asia/Tehran')->toDateString()] = true;
            foreach ($batch as $player) $rows[] = [
                'joined' => CarbonImmutable::parse($player->created_at, 'UTC')->setTimezone('Asia/Tehran')->toDateString(),
                'active_days' => array_keys($active[$player->id] ?? []),
            ];
        }
        return new RetentionRows($rows, $truncated);
    }
}
