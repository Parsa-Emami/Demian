<?php
declare(strict_types=1);

namespace App\Services\Performance;

/** Request/process-local bounded retry for explicitly idempotent reads only. */
final class ResilientRead
{
    public static function execute(callable $read, callable $isTransient, int $attempts=2): mixed
    {
        if ($attempts<1 || $attempts>3) throw new \InvalidArgumentException('Invalid retry budget');
        for ($attempt=1;;$attempt++) {
            try { return $read(); }
            catch (\Throwable $error) {
                if ($attempt >= $attempts || !$isTransient($error)) throw $error;
                usleep(random_int(10_000,25_000)*$attempt);
            }
        }
    }
}
