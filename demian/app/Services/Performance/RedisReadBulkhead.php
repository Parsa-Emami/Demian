<?php
declare(strict_types=1);

namespace App\Services\Performance;

use Illuminate\Support\Facades\Redis;

/** Distributed leased semaphore, for optional bounded read work only, never writes. */
final class RedisReadBulkhead
{
    public function execute(string $namespace, callable $read, int $limit=8): mixed
    {
        if (!preg_match('/^[a-z0-9][a-z0-9-]{2,47}$/D',$namespace) || $limit<1 || $limit>32) {
            throw new \InvalidArgumentException('Invalid bulkhead policy');
        }
        $redis=Redis::connection('dea60');
        $key='dea60:bulkhead:'.hash('sha256',$namespace);
        $owner=bin2hex(random_bytes(16));
        // Redis server clock prevents per-replica clock skew.
        $granted=$redis->eval(<<<'LUA'
local t=redis.call('TIME')
local now=t[1]*1000+math.floor(t[2]/1000)
redis.call('ZREMRANGEBYSCORE',KEYS[1],'-inf',now)
if redis.call('ZCARD',KEYS[1])>=tonumber(ARGV[2]) then return 0 end
redis.call('ZADD',KEYS[1],now+10000,ARGV[1])
redis.call('PEXPIRE',KEYS[1],11000)
return 1
LUA,1,$key,$owner,(string)$limit);
        if ((int)$granted!==1) throw new ReadCacheBusy('Optional read capacity exhausted');
        try { return $read(); }
        finally {
            try { $redis->zrem($key,$owner); } catch (\Throwable) { /* lease expires */ }
        }
    }
}
