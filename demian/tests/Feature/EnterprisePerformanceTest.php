<?php
declare(strict_types=1);

namespace Tests\Feature;

use App\Services\Performance\ReadCacheBusy;
use App\Services\Performance\RedisReadBulkhead;
use App\Services\Performance\RedisReadCache;
use App\Services\Performance\RedisReadCircuit;
use App\Services\Performance\ResilientRead;
use Illuminate\Support\Facades\Redis;
use Tests\TestCase;

final class EnterprisePerformanceTest extends TestCase
{
    public function test_keys_are_version_and_namespace_bound(): void
    {
        $sha=str_repeat('a',64);
        $first=RedisReadCache::key('environment-one','lab-read-model',$sha);
        self::assertNotSame($first,RedisReadCache::key('environment-two','lab-read-model',$sha));
        self::assertNotSame($first,RedisReadCache::key('environment-one','lab-read-model',str_repeat('b',64)));
        $this->expectException(\InvalidArgumentException::class);
        RedisReadCache::key('environment-one','private-tenant',$sha);
    }

    public function test_disabled_cache_does_not_require_redis(): void
    {
        config(['dea-performance.enabled'=>false]);
        self::assertSame(['ok'=>true],app(RedisReadCache::class)->remember('lab-read-model',str_repeat('a',64),fn()=>['ok'=>true]));
    }

    public function test_bounded_retry_only_on_classified_transient_error(): void
    {
        $calls=0;
        $result=ResilientRead::execute(function()use(&$calls){
            if (++$calls===1) throw new \RuntimeException('transient');
            return 'ok';
        },fn($e)=>$e instanceof \RuntimeException);
        self::assertSame('ok',$result);
        self::assertSame(2,$calls);
        $this->expectException(\LogicException::class);
        ResilientRead::execute(fn()=>throw new \LogicException('not transient'),fn()=>false);
    }

}
