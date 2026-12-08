<?php
declare(strict_types=1);
namespace App\Http\Tenancy;

use App\Application\Tenancy\ContextDenied;
use App\Infrastructure\Tenancy\Platform\DatabasePlatformControl;
use Illuminate\Support\Facades\DB;
use App\Services\Arcade\AnalyticsCsv;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final readonly class PlatformSaasRevenueController
{
    public function __construct(private TenantRequestContext $context,private DatabasePlatformControl $analytics) {}

    public function __invoke(Request $request,string $days,string $format): Response
    {
        $headers=NativeRuntimeGateway::HEADERS;
        try {
            if (!$request->isMethod('GET') || $request->query->count()!==0 || $request->getContent()!=='' || $request->headers->has('cookie') || !in_array($days,['7','30','90'],true) || !in_array($format,['json','csv','html'],true)) throw new ContextDenied();
            $host=$this->context->validatedHost($request);
            $expected=config('dea-saas-revenue.platform_host');
            if (!is_string($expected) || $host!==$expected || (new \App\Application\Tenancy\HostName($expected))->value!==$expected || DB::table('dea_verified_hosts')->where('host',$host)->exists() || DB::table('dea_provisioning')->where('host',$host)->exists()) throw new ContextDenied();
            \App\Infrastructure\Tenancy\LegacyHostBoundary::permitProvisioning(new \App\Application\Tenancy\HostName($host));
            $auth=$request->headers->all('authorization');
            if (count($auth)!==1 || !preg_match('/\ABearer ([a-f0-9]{64})\z/D',$auth[0],$m)) throw new ContextDenied();
            $report=$this->analytics->revenueAnalytics($m[1],(int)$days);
            if ($format==='csv') {
                $out=fopen('php://temp','w+b');
                if ($out===false) throw new ContextDenied();
                try {AnalyticsCsv::write($out,$report);rewind($out);$csv=stream_get_contents($out);if ($csv===false) throw new ContextDenied();}
                finally {fclose($out);}
                return response($csv,200,$headers+['Content-Type'=>'text/csv; charset=UTF-8','Content-Disposition'=>'attachment; filename="demian-saas-revenue.csv"']);
            }
            if ($format==='html') return response()->view('enterprise.platform-saas-revenue',['report'=>$report],200,$headers);
            return response()->json($report,200,$headers+['Content-Disposition'=>'attachment; filename="demian-saas-revenue.json"']);
        } catch (\DomainException|\InvalidArgumentException|\ValueError|\JsonException|\Illuminate\Database\QueryException|\Illuminate\Validation\ValidationException|\Domain\Tenancy\TenantConcurrencyConflict) {
            return response()->json(['message'=>'SaaS revenue unavailable.'],403,$headers);
        }
    }
}
