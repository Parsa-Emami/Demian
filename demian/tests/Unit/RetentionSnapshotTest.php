<?php

namespace Tests\Unit;

use App\Application\Analytics\RetentionReader;
use App\Application\Analytics\RetentionRows;
use App\Application\Analytics\RetentionSnapshot;
use DateTimeImmutable;
use Domain\Shared\Clock;
use PHPUnit\Framework\TestCase;

final class RetentionSnapshotTest extends TestCase
{
    public function test_use_case_normalizes_cutoff_and_delegates_to_port_without_laravel(): void
    {
        $clock = $this->createStub(Clock::class);
        $clock->method('now')->willReturn(new DateTimeImmutable('2026-11-16T21:00:00Z'));
        $reader = $this->createMock(RetentionReader::class);
        $reader->expects(self::once())->method('read')
            ->with(self::callback(static fn (DateTimeImmutable $date): bool => $date->format('Y-m-d H:i:s P') === '2026-11-17 00:00:00 +03:30'), 90, true)
            ->willReturn(new RetentionRows([['joined' => '2026-11-01', 'active_days' => ['2026-11-02']]], false));

        $result = (new RetentionSnapshot($clock, $reader))->execute(999, true);
        self::assertSame('ok', $result['status']);
        self::assertSame('2026-11-17', $result['as_of']);
        self::assertSame(100.0, $result['cohorts'][0]['d1']['percent']);
        self::assertSame(90, $result['days']);
        self::assertSame(1, $result['players']);
    }

    public function test_empty_and_truncated_results_preserve_existing_contract(): void
    {
        $clock = $this->createMock(Clock::class);
        $clock->expects(self::never())->method('now');
        foreach ([false => 'no_data', true => 'incomplete'] as $truncated => $status) {
            $reader = $this->createMock(RetentionReader::class);
            $reader->expects(self::once())->method('read')->with(self::isInstanceOf(DateTimeImmutable::class), 1, false)
                ->willReturn(new RetentionRows([], (bool) $truncated));
            $result = (new RetentionSnapshot($clock, $reader))->execute(0, false, new DateTimeImmutable('2026-11-17T00:00:00Z'));
            self::assertSame($status, $result['status']);
            self::assertSame([], $result['cohorts']);
            self::assertSame((bool) $truncated, $result['truncated']);
        }
    }
}
