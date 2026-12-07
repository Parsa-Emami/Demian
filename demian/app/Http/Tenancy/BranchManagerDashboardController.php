<?php

declare(strict_types=1);

namespace App\Http\Tenancy;

use App\Application\Tenancy\ContextDenied;
use App\Infrastructure\Tenancy\DatabaseBranchManager;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final readonly class BranchManagerDashboardController
{
    public function __construct(private TenantRequestContext $requests,private DatabaseBranchManager $managers) {}

    public function __invoke(Request $request): Response
    {
        $headers=['Cache-Control'=>'private, no-store, max-age=0','Vary'=>'Authorization, Host','X-Content-Type-Options'=>'nosniff','Content-Security-Policy'=>"default-src 'none'; style-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",'Referrer-Policy'=>'no-referrer','X-Frame-Options'=>'DENY'];
        try {
            $host=$this->requests->validatedHost($request);
            $values=$request->headers->all('authorization');
            if (count($values)!==1 || !preg_match('/\ABearer ([0-9a-f]{64})\z/D',$values[0],$match)) throw new ContextDenied();
            $summary=$this->managers->dashboard($host,$match[1]);
            if ($request->expectsJson()) return response()->json($summary,200,$headers);
            return response()->view('enterprise.branch-manager-dashboard',['summary'=>$summary],200,$headers);
        } catch (ContextDenied) {
            return response()->json(['message'=>'Branch access unavailable.'],403,$headers);
        }
    }
}
