<?php
declare(strict_types=1);
namespace App\Http\Middleware;

use App\Application\Tenancy\ContextDenied;
use App\Http\Tenancy\TenantRequestContext;
use App\Infrastructure\Tenancy\LegacyHostBoundary;
use Closure;
use Illuminate\Database\QueryException;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final readonly class RequireLegacyOrigin
{
    public function __construct(private TenantRequestContext $context) {}

    public function handle(Request $request,Closure $next): Response
    {
        try {
            if (LegacyHostBoundary::enabled()) {
                LegacyHostBoundary::permitLegacy($this->context->validatedHost($request));
            }
        } catch (ContextDenied|\InvalidArgumentException|QueryException) {
            return response()->json(['message'=>'Not found.'],404,[
                'Cache-Control'=>'private, no-store, max-age=0',
                'Vary'=>'Host, Authorization',
                'X-Content-Type-Options'=>'nosniff',
                'Referrer-Policy'=>'no-referrer',
            ]);
        }
        return $next($request);
    }
}
