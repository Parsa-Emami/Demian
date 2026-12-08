<?php

declare(strict_types=1);

namespace App\Http\Tenancy;

use App\Application\Tenancy\AuthenticatedStaff;
use App\Application\Tenancy\ContextDenied;
use App\Application\Tenancy\HostName;
use App\Application\Tenancy\ResolvedTenant;
use App\Application\Tenancy\TenantContextResolver;
use Illuminate\Http\Request;

final readonly class TenantRequestContext
{
    public function __construct(private TenantContextResolver $resolver) {}

    public function forRequest(Request $request,?AuthenticatedStaff $actor): ResolvedTenant
    {
        return $this->resolver->establish($this->validatedHost($request),$actor);
    }

    public function bearer(Request $request): array
    {
        if ($request->headers->has('cookie') || $request->headers->has('x-http-method-override') || $request->getRealMethod()!==$request->getMethod() || $request->query->count()!==0) throw new ContextDenied();
        $host=(new HostName($this->validatedHost($request)))->value;
        $origin=$request->headers->all('origin');
        if ($origin!==[] && $origin!==['https://'.$host]) throw new ContextDenied();
        $auth=$request->headers->all('authorization');
        if (count($auth)!==1 || !is_string($auth[0]) || !preg_match('/\\A Bearer ([a-f0-9]{64})\\z/Dx',$auth[0],$match)) throw new ContextDenied();
        return [$host,$match[1]];
    }

    public function validatedHost(Request $request): string
    {
        $hosts=$request->headers->all('host');
        if (count($hosts)!==1 || !is_string($hosts[0])) throw new ContextDenied();
        foreach (['forwarded','x-forwarded-host','x-original-host','x-tenant-id','x-branch-id','x-organization-id'] as $header) {
            if ($request->headers->has($header)) throw new ContextDenied();
        }
        foreach (['tenant','tenant_id','tenantId','organization','organization_id','organizationId','branch','branch_id','branchId'] as $key) {
            if ($request->query->has($key) || $request->request->has($key) || $request->route($key)!==null || ($request->isJson() && $request->json()->has($key))) throw new ContextDenied();
        }
        return $hosts[0];
    }
}
