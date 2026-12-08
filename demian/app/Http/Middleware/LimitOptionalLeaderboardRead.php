<?php
declare(strict_types=1);

namespace App\Http\Middleware;

use App\Services\Performance\ReadCacheBusy;
use App\Services\Performance\RedisReadBulkhead;
use App\Services\Performance\RedisReadCircuit;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final class LimitOptionalLeaderboardRead
{
    public function handle(Request $request, Closure $next): Response
    {
        if (config('dea-performance.enabled')!==true) return $next($request);
        $namespace=(string)config('dea-performance.namespace');
        if (!extension_loaded('redis') || !preg_match('/^[a-z0-9][a-z0-9-]{2,47}$/D',$namespace)) {
            return response()->json(['message'=>'Leaderboard temporarily unavailable.'],503,[
                'Retry-After'=>'2','Cache-Control'=>'private, no-store',
            ]);
        }
        // Only on the explicit public leaderboard read routes; never retry or cache their data.
        try {
            return app(RedisReadBulkhead::class)->execute($namespace,
                fn()=>app(RedisReadCircuit::class)->execute($namespace,fn()=>$next($request)));
        } catch (ReadCacheBusy|\RedisException) {
            return response()->json(['message'=>'Leaderboard temporarily unavailable.'],503,[
                'Retry-After'=>'2','Cache-Control'=>'private, no-store',
            ]);
        }
    }
}
