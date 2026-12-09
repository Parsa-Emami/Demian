<?php
declare(strict_types=1);

namespace Tests\Integration;

use App\Services\Performance\ReadCacheBusy;
use App\Services\Performance\RedisReadBulkhead;
use App\Services\Performance\RedisReadCache;
use App\Services\Performance\RedisReadCircuit;
use App\Services\Performance\ResilientRead;
use Illuminate\Support\Facades\Redis;
use Tests\TestCase;

final class EnterprisePerformanceRedisTest extends TestCase
{
    public function test_real_redis_cache_bulkhead_and_circuit(): void
    {
        self::assertSame('yes',getenv('DEMIAN_DEA60_REAL_REDIS'),'Dedicated Redis lab required');
        $namespace='lab-'.bin2hex(random_bytes(8));
        config(['dea-performance.enabled'=>true,'dea-performance.namespace'=>$namespace]);
        $cache=app(RedisReadCache::class);
        $revision=str_repeat('a',64);
        $calls=0;
        $loader=function()use(&$calls){$calls++;return ['value'=>'public'];};
        self::assertSame(['value'=>'public'],$cache->remember('lab-read-model',$revision,$loader));
        self::assertSame(['value'=>'public'],$cache->remember('lab-read-model',$revision,$loader));
        self::assertSame(1,$calls);
        $key=RedisReadCache::key($namespace,'lab-read-model',str_repeat('b',64));
        Redis::connection('dea60')->setex($key.':lock',5,'other-owner');
        try {
            $cache->remember('lab-read-model',str_repeat('b',64),$loader);
            self::fail('Busy cache should not call the loader');
        } catch (ReadCacheBusy) { self::assertSame(1,$calls); }
        $bulkhead=app(RedisReadBulkhead::class);
        $bulkhead->execute($namespace,function()use($bulkhead,$namespace){
            try { $bulkhead->execute($namespace,fn()=>self::fail('Excess work admitted'),1); self::fail('Expected rejection'); }
            catch (ReadCacheBusy) { self::assertTrue(true); }
        },1);
        self::assertSame('released',$bulkhead->execute($namespace,fn()=>'released',1));
        $circuit=app(RedisReadCircuit::class);
        for ($i=0;$i<3;$i++) $circuit->execute($namespace,fn()=>response('unavailable',503));
        $this->expectException(ReadCacheBusy::class);
        $circuit->execute($namespace,fn()=>self::fail('Open circuit admitted work'));
    }
}
