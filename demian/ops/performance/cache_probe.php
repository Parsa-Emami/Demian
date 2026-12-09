<?php
declare(strict_types=1);
// Disposable CLI lab only. No business data or production configuration.
require __DIR__.'/../../vendor/autoload.php';
$app=require __DIR__.'/../../bootstrap/app.php';
$app->make(\Illuminate\Contracts\Console\Kernel::class)->bootstrap();
if (getenv('DEMIAN_DEA60_REAL_REDIS')!=='yes' || config('app.env')!=='testing') exit(2);
$namespace=(string)config('dea-performance.namespace');
$mode=$argv[1]??'';
$redis=$mode==='outage'?null:\Illuminate\Support\Facades\Redis::connection('dea60');
$cache=app(\App\Services\Performance\RedisReadCache::class);
$revision=hash('sha256','synthetic-immutable-data');
if ($mode==='probe') {
    try {
        $value=$cache->remember('lab-read-model',$revision,function()use($redis,$namespace){
            $redis->incr('dea60:lab:'.$namespace.':loads');
            usleep(75_000);
            return ['value'=>'synthetic'];
        });
        if ($value!==['value'=>'synthetic']) exit(3);
        echo "ok\n";
    } catch (\App\Services\Performance\ReadCacheBusy) { echo "busy\n"; }
} elseif ($mode==='count') {
    echo (int)$redis->get('dea60:lab:'.$namespace.':loads'),"\n";
} elseif ($mode==='outage') {
    $value=$cache->remember('lab-read-model',$revision,fn()=>['value'=>'fallback']);
    if ($value!==['value'=>'fallback']) exit(4);
    echo "fallback\n";
} else exit(2);
