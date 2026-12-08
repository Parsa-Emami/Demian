<?php
declare(strict_types=1);
namespace Tests\Feature;

use App\Http\Middleware\AuthenticateArcadePlayer;
use App\Http\Middleware\AuthenticateCafeCashier;
use App\Http\Middleware\RequireCafePermission;
use App\Http\Middleware\RequireLegacyOrigin;
use Illuminate\Support\Facades\Route;
use Tests\TestCase;

final class AuthorizationRouteInventoryTest extends TestCase
{
    private function key(array $methods,string $uri): string
    {
        if (in_array('GET',$methods,true)) $methods=array_values(array_diff($methods,['HEAD']));
        sort($methods);
        return implode(',',$methods).' '.$uri;
    }

    public function test_registered_http_routes_have_reviewed_actions_and_authentication_boundaries(): void
    {
        app(\Illuminate\Contracts\Http\Kernel::class);
        $manifest=json_decode(file_get_contents(base_path('docs/enterprise-architecture/authorization-route-inventory.json')),true,32,JSON_THROW_ON_ERROR);
        self::assertSame(1,$manifest['schema']);self::assertSame('DEA-51',$manifest['phase']);
        $expected=[];
        foreach ($manifest['routes'] as $r) {
            $key=$this->key($r['methods'],$r['uri']);
            self::assertArrayNotHasKey($key,$expected);$expected[$key]=$r;
        }
        $actual=[];
        foreach (Route::getRoutes() as $route) {
            $key=$this->key($route->methods(),$route->uri());
            self::assertArrayNotHasKey($key,$actual);$actual[$key]=true;
            self::assertArrayHasKey($key,$expected,'Unreviewed route: '.$key);
            $r=$expected[$key];
            $handler=$route->getActionName();
            if ($handler!=='Closure' && !str_contains($handler,'@') && class_exists($handler) && method_exists($handler,'__invoke')) $handler.='@__invoke';
            self::assertSame($r['handler'],$handler,$key);
            $middleware=app('router')->gatherRouteMiddleware($route);
            if (in_array($r['zone'],['legacy-web','legacy-api'],true)) self::assertContains(RequireLegacyOrigin::class,$middleware,$key);
            if ($r['zone']==='enterprise-fixture') {
                self::assertNotContains(RequireLegacyOrigin::class,$middleware,$key);
                self::assertTrue(app()->environment('testing'));
            }
            if ($r['auth']==='cashier-session') self::assertContains(AuthenticateCafeCashier::class,$middleware,$key);
            if ($r['auth']==='player-bearer') self::assertContains(AuthenticateArcadePlayer::class,$middleware,$key);
            if ($r['permission']!==null) self::assertContains(RequireCafePermission::class.':'.$r['permission'],$middleware,$key);
        }
        foreach ($expected as $key=>$r) {
            if ($r['studio'] && config('demian-arcade.api_only',false)) continue;
            if ($r['scope']==='local-storage-capability' && !isset($actual[$key])) continue;
            self::assertArrayHasKey($key,$actual,'Reviewed route disappeared: '.$key);
        }
    }

    public function test_dynamic_dispatch_operation_inventory_matches_explicit_source_allowlists(): void
    {
        $m=json_decode(file_get_contents(base_path('docs/enterprise-architecture/authorization-route-inventory.json')),true,32,JSON_THROW_ON_ERROR);
        $gateway=file_get_contents(app_path('Http/Tenancy/NativeRuntimeGateway.php'));
        preg_match_all("/in_array\\(\\\$operation,\\[([^\\]]+)\\],true\\)/",$gateway,$lists);
        $player=[];
        foreach ($lists[1] as $list) {
            preg_match_all("/'([a-z-]+)'/",$list,$ops);
            $player=array_merge($player,$ops[1]);
        }
        preg_match_all("/^\\s*'([a-z-]+)'\\s*=>\\\$keys===/m",$gateway,$staff);
        self::assertEqualsCanonicalizing(array_keys($m['operations']['native.player']),$player);
        self::assertEqualsCanonicalizing(array_keys($m['operations']['native.staff']),$staff[1]);
        foreach (Route::getRoutes() as $route) {
            $group=match($route->uri()){'_dea-closure02/player/{operation}'=>'closure02.player','_dea-closure02b/player/{operation}'=>'closure02b.player',default=>null};
            if ($group===null) continue;
            self::assertEqualsCanonicalizing(array_keys($m['operations'][$group]),explode('|',$route->wheres['operation']));
        }
    }
}
