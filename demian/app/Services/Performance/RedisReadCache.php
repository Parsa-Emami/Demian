<?php
declare(strict_types=1);

namespace App\Services\Performance;

use Illuminate\Support\Facades\Redis;

/** Only immutable, public, version-bound read models. Never auth, money or tenant-private data. */
final class RedisReadCache
{
    public static function key(string $namespace, string $scope, string $revision): string
    {
        if (!preg_match('/^[a-z0-9][a-z0-9-]{2,47}$/D',$namespace)
            || !in_array($scope,['public-character-roster','lab-read-model'],true)
            || !preg_match('/^[a-f0-9]{64}$/D',$revision)) {
            throw new \InvalidArgumentException('Invalid read-cache identity');
        }
        return 'dea60:{'.hash('sha256',$namespace.'|'.$scope.'|'.$revision).'}';
    }

    /**
     * Loader must be bounded, read-only and safe to run once without Redis.
     * Cache outage -> caller's cheap local source; contention -> no extra load.
     */
    public function remember(string $scope,string $revision,callable $loader): array
    {
        if (config('dea-performance.enabled') !== true) return $loader();
        $key=self::key((string)config('dea-performance.namespace'),$scope,$revision);
        $owner=bin2hex(random_bytes(16));
        try {
            $redis=Redis::connection('dea60');
            // One atomic get-or-acquire; lease only protects cache population.
            $result=$redis->eval(<<<'LUA'
local value=redis.call('GET',KEYS[1])
if value then return {1,value} end
if redis.call('SET',KEYS[2],ARGV[1],'NX','PX',5000) then return {2,''} end
return {0,''}
LUA,2,$key.':value',$key.':lock',$owner);
        } catch (\Throwable) {
            return $loader();
        }
        if (!is_array($result) || count($result)!==2) return $loader();
        if ((int)$result[0]===1) {
            $cached=$this->decode((string)$result[1]);
            if ($cached!==null) return $cached;
            // Corrupt value must not be interpreted as business state.
            return $loader();
        }
        if ((int)$result[0]!==2) {
            for ($attempt=0;$attempt<4;$attempt++) {
                usleep(25_000);
                try {
                    $cached=$redis->get($key.':value');
                    if (is_string($cached) && ($decoded=$this->decode($cached))!==null) return $decoded;
                } catch (\Throwable) { break; }
            }
            throw new ReadCacheBusy('Read cache population in progress');
        }
        try {
            $value=$loader();
            $encoded=json_encode($value,JSON_THROW_ON_ERROR);
            if (strlen($encoded)<=262144) {
                try {
                    // Atomic owner-checked publication prevents expired lease holder overwrite.
                    $redis->eval(<<<'LUA'
if redis.call('GET',KEYS[2])~=ARGV[1] then return 0 end
redis.call('SET',KEYS[1],ARGV[2],'EX',ARGV[3])
redis.call('DEL',KEYS[2])
return 1
LUA,2,$key.':value',$key.':lock',$owner,$encoded,(string)random_int(240,300));
                } catch (\Throwable) { /* Cache is disposable; source result remains valid. */ }
            }
            return $value;
        } finally {
            try {
                $redis->eval("if redis.call('GET',KEYS[1])==ARGV[1] then return redis.call('DEL',KEYS[1]) end return 0",1,$key.':lock',$owner);
            } catch (\Throwable) { /* Lease expiry bounds recovery. */ }
        }
    }

    private function decode(string $json): ?array
    {
        if (strlen($json)>262144) return null;
        try { $value=json_decode($json,true,32,JSON_THROW_ON_ERROR); return is_array($value)?$value:null; }
        catch (\JsonException) { return null; }
    }
}
