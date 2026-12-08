<?php
declare(strict_types=1);
namespace App\Http\Tenancy;

use App\Application\Tenancy\ContextDenied;
use App\Infrastructure\Tenancy\DatabaseTenantCampaignPerformance;
use App\Services\Arcade\AnalyticsCsv;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final readonly class TenantCampaignPerformanceController
{
    public function __construct(private TenantRequestContext $context,private DatabaseTenantCampaignPerformance $analytics) {}

    public function __invoke(Request $request,string $days,string $format): Response
    {
        $headers=NativeRuntimeGateway::HEADERS;
        try {
            if (!$request->isMethod('GET') || $request->query->count()!==0 || $request->getContent()!=='' || $request->headers->has('cookie') || !in_array($days,['7','30','90'],true) || !in_array($format,['json','csv','html'],true)) throw new ContextDenied();
            $host=$this->context->validatedHost($request);
            $auth=$request->headers->all('authorization');
            if (count($auth)!==1 || !preg_match('/\ABearer ([a-f0-9]{64})\z/D',$auth[0],$m)) throw new ContextDenied();
            $report=$this->analytics->snapshot($host,$m[1],(int)$days);
            if ($format==='csv') {
                $out=fopen('php://temp','w+b');
                if ($out===false) throw new ContextDenied();
                try {AnalyticsCsv::write($out,$report);rewind($out);$csv=stream_get_contents($out);if ($csv===false) throw new ContextDenied();}
                finally {fclose($out);}
                return response($csv,200,$headers+['Content-Type'=>'text/csv; charset=UTF-8','Content-Disposition'=>'attachment; filename="demian-campaign-performance.csv"']);
            }
            if ($format==='html') return response()->view('enterprise.tenant-campaign-performance',['report'=>$report],200,$headers);
            return response()->json($report,200,$headers+['Content-Disposition'=>'attachment; filename="demian-campaign-performance.json"']);
        } catch (\DomainException|\InvalidArgumentException|\ValueError|\JsonException|\Illuminate\Database\QueryException|\Illuminate\Validation\ValidationException|\Domain\Tenancy\TenantConcurrencyConflict) {
            return response()->json(['message'=>'Campaign performance unavailable.'],403,$headers);
        }
    }
}
