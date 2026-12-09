<?php
declare(strict_types=1);
namespace App\Http\Tenancy;

use App\Application\Tenancy\ContextDenied;
use App\Infrastructure\Tenancy\DatabaseFeatureEntitlements;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final readonly class EntitlementReportController
{
    public function __construct(private TenantRequestContext $context,private DatabaseFeatureEntitlements $entitlements) {}
    public function __invoke(Request $request): Response
    {
        $headers=['Cache-Control'=>'private, no-store, max-age=0','Vary'=>'Authorization, Host','X-Content-Type-Options'=>'nosniff','Content-Security-Policy'=>"default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",'X-Frame-Options'=>'DENY','Referrer-Policy'=>'no-referrer'];
        try {
            if (!$request->isMethod('GET') || $request->query->count()!==0 || $request->getContent()!=='') throw new ContextDenied();
            $host=$this->context->validatedHost($request);
            $values=$request->headers->all('authorization');
            if (count($values)!==1 || !preg_match('/\ABearer ([0-9a-f]{64})\z/D',$values[0],$m)) throw new ContextDenied();
            return response()->json($this->entitlements->reportSummary($host,$m[1]),200,$headers);
        } catch (\DomainException|\InvalidArgumentException|\ValueError|\Domain\Tenancy\TenantConcurrencyConflict) {
            return response()->json(['message'=>'Feature unavailable.'],403,$headers);
        }
    }
}
