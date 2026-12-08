<?php
declare(strict_types=1);
namespace App\Http\Tenancy;

use App\Application\Tenancy\ContextDenied;
use App\Application\Tenancy\HostName;
use App\Infrastructure\Tenancy\LegacyHostBoundary;
use App\Infrastructure\Tenancy\DatabaseTenantBranding;
use Domain\Tenancy\Branding\BrandTokens;
use Domain\Tenancy\Localization\TenantLocale;
use App\Infrastructure\Tenancy\DatabaseTenantConfiguration;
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
            $profile=config('dea-localization.fixture_enabled')===true
                ? app(DatabaseTenantConfiguration::class)->publicFixture($host->value) : new TenantLocale('fa','Asia/Tehran',1);
            if ($asset==='manifest.webmanifest') {
                $tokens=config('dea-branding.fixture_enabled')===true
                    ? app(DatabaseTenantBranding::class)->publicFixtureTokens($host->value) : BrandTokens::DEFAULT;
                $manifest=['id'=>'/_dea-native','start_url'=>'/_dea-native','scope'=>'/_dea-native',
                    'name'=>$tokens['name'].' · Native Lab','short_name'=>mb_substr($tokens['name'],0,24),
                    'display'=>'standalone','lang'=>$profile->locale,'dir'=>$profile->publicView()['direction'],'theme_color'=>$tokens['surface'],'background_color'=>$tokens['surface'],
                    'icons'=>[['src'=>'/_dea-native/icon-192.png','sizes'=>'192x192','type'=>'image/png','purpose'=>'any'],
                              ['src'=>'/_dea-native/icon-512.png','sizes'=>'512x512','type'=>'image/png','purpose'=>'any']]];
                return response(json_encode($manifest,JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE),200,array_replace(NativeRuntimeGateway::HEADERS,['Content-Type'=>'application/manifest+json; charset=utf-8']));
            }
            if (in_array($asset,['icon-192.png','icon-512.png'],true)) {
                $file=public_path('icons/demian-'.($asset==='icon-192.png'?'192':'512').'.png');
                if (!is_file($file)) throw new ContextDenied();
                return response(file_get_contents($file),200,array_replace(NativeRuntimeGateway::HEADERS,['Content-Type'=>'image/png']));
            }
            [$path,$type]=match($asset) {
                null=>[$profile->locale==='en'?'views/enterprise/native-runtime.en.html':'views/enterprise/native-runtime.html','text/html; charset=utf-8'],
                'locale.mjs'=>['js/ui/TenantLocale.mjs','text/javascript; charset=utf-8'],
                'client.mjs'=>['js/game/leaderboard/NativeRuntimeClient.mjs','text/javascript; charset=utf-8'],
                'page.mjs'=>['js/game/leaderboard/NativeRuntimePage.mjs','text/javascript; charset=utf-8'],
                'page.css'=>['css/native-runtime.css','text/css; charset=utf-8'],
                'runner.mjs'=>[null,'text/javascript; charset=utf-8'],
                default=>throw new ContextDenied(),
            };
            $file=$path===null?storage_path('app/native-runtime/runner.mjs'):resource_path($path);
            if (!is_file($file)) throw new ContextDenied();
            $body=file_get_contents($file);
            if ($asset===null) $body=str_replace('__DEMIAN_LOCALE_PROFILE__',htmlspecialchars(json_encode($profile->publicView(),JSON_THROW_ON_ERROR|JSON_UNESCAPED_SLASHES),ENT_QUOTES,'UTF-8'),$body);
            return response($body,200,array_replace(NativeRuntimeGateway::HEADERS,['Content-Type'=>$type,'Content-Security-Policy'=>"default-src 'none'; script-src 'self'; style-src 'self'; manifest-src 'self'; img-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"]));
        } catch (\DomainException|\InvalidArgumentException|\JsonException|\Illuminate\Database\QueryException) {
            return response('Not found.',404,NativeRuntimeGateway::HEADERS);
        }
    }
}
