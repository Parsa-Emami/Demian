<?php
declare(strict_types=1);

namespace App\Services\Performance;

use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\Redis;

/** Rolling failure circuit for optional SQL reads. Never wraps a write or retries SQL. */
final class RedisReadCircuit
{
    public function execute(string $namespace, callable $read): mixed
    {
        if (!preg_match('/^[a-z0-9][a-z0-9-]{2,47}$/D',$namespace)) {
            throw new \InvalidArgumentException('Invalid circuit namespace');
        }
        $redis=Redis::connection('dea60');
        $key='dea60:circuit:{'.hash('sha256',$namespace).'}';
        // The cooldown is bounded; after it expires the bulkhead bounds recovery traffic.
        if ($redis->get($key.':open')!==null && $redis->get($key.':open')!==false) {
            throw new ReadCacheBusy('Optional read circuit open');
        }
        try { return $read(); }
        catch (QueryException $error) {
            try {
                $redis->eval(<<<'LUA'
local failures=redis.call('INCR',KEYS[1])
if failures==1 then redis.call('EXPIRE',KEYS[1],30) end
if failures>=3 then
  redis.call('SET',KEYS[2],'1','EX',10)
  redis.call('DEL',KEYS[1])
end
return failures
LUA,2,$key.':failures',$key.':open');
            } catch (\Throwable) { /* Preserve original SQL error. */ }
            throw $error;
        }
    }
}
