<?php

namespace App\Application\Analytics\V1;

final readonly class RetentionSnapshotDto
{
    public function __construct(
        public string $status,
        public string $asOf,
        public int $days,
        public int $players,
        public bool $truncated,
        public array $cohorts,
    ) {}

    public function toArray(): array
    {
        return ['status' => $this->status,
            'timezone' => 'Asia/Tehran', 'as_of' => $this->asOf, 'days' => $this->days,
            'definition' => 'Exact-day verified-play retention of surviving registered accounts; mature days only.',
            'limitations' => ['Practice and unregistered play excluded', 'Deleted accounts excluded', 'Not a causal measure of game quality'],
            'players' => $this->players, 'truncated' => $this->truncated,
            'cohorts' => $this->cohorts];
    }
}
