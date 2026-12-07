<?php

declare(strict_types=1);

namespace App\Http\Tenancy;

use App\Application\Tenancy\AuthenticatedStaff;
use App\Application\Tenancy\ContextDenied;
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
