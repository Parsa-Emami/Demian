<?php
declare(strict_types=1);
namespace App\Http\Tenancy;

use App\Application\Tenancy\ContextDenied;
use App\Application\Tenancy\HostName;
use App\Infrastructure\Tenancy\LegacyHostBoundary;
use App\Infrastructure\Tenancy\TenantRows;
use Domain\Shared\Clock;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

final readonly class NativeRuntimePage
{
    public function __construct(private TenantRequestContext $context,private Clock $clock) {}
    public function __invoke(Request $request,?string $asset=null): Response
    {
        try {
            if (!app()->environment('testing') || config('dea-native-runtime.fixture_enabled')!==true || config('dea-native-plane.fixture_enabled')!==true || !LegacyHostBoundary::enabled() || $request->query->count()!==0) throw new ContextDenied();
            $host=new HostName($this->context->validatedHost($request));
            LegacyHostBoundary::permitProvisioning($host);
            $known=DB::table('dea_verified_hosts as h')->join('dea_tenants as t','t.id','=','h.tenant_id')->where('h.host',$host->value)->whereNull('h.revoked_at')->where('t.state','active')->where('h.verified_at','<=',TenantRows::stamp($this->clock->now()))->whereNotExists(function($q){$q->selectRaw('1')->from('dea_legacy_migrations as m')->whereColumn('m.tenant_id','t.id');})->exists();
            if (!$known) throw new ContextDenied();
            [$path,$type]=match($asset) {
                null=>['views/enterprise/native-runtime.html','text/html; charset=utf-8'],
                'client.mjs'=>['js/game/leaderboard/NativeRuntimeClient.mjs','text/javascript; charset=utf-8'],
                'page.mjs'=>['js/game/leaderboard/NativeRuntimePage.mjs','text/javascript; charset=utf-8'],
                'page.css'=>['css/native-runtime.css','text/css; charset=utf-8'],
                'runner.mjs'=>[null,'text/javascript; charset=utf-8'],
                default=>throw new ContextDenied(),
            };
            $file=$path===null?storage_path('app/native-runtime/runner.mjs'):resource_path($path);
            if (!is_file($file)) throw new ContextDenied();
            return response(file_get_contents($file),200,array_replace(NativeRuntimeGateway::HEADERS,['Content-Type'=>$type,'Content-Security-Policy'=>"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"]));
        } catch (\DomainException|\InvalidArgumentException) {
            return response('Not found.',404,NativeRuntimeGateway::HEADERS);
        }
    }
}
