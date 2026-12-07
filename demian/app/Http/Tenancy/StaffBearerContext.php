<?php

declare(strict_types=1);

namespace App\Http\Tenancy;

use App\Application\Tenancy\ContextDenied;
use App\Application\Tenancy\ResolvedTenant;
use App\Application\Tenancy\StaffSessionService;
use Illuminate\Http\Request;

final readonly class StaffBearerContext
{
    public function __construct(private TenantRequestContext $requests,private StaffSessionService $sessions) {}

    public function authenticate(Request $request): ResolvedTenant
    {
        $host=$this->requests->validatedHost($request);
        $values=$request->headers->all('authorization');
        if (count($values)!==1 || !preg_match('/\ABearer ([0-9a-f]{64})\z/D',$values[0],$match)) throw new ContextDenied();
        return $this->sessions->authenticate($host,$match[1]);
    }
}
