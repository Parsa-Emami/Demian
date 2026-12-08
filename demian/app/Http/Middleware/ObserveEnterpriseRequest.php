<?php
declare(strict_types=1);

namespace App\Http\Middleware;

use App\Services\Observability\RequestTelemetry;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;

final readonly class ObserveEnterpriseRequest
{
    public function __construct(private RequestTelemetry $telemetry) {}

    public function handle(Request $request, Closure $next): Response
    {
        if (config('dea-observability.enabled') !== true) return $next($request);
        $wall = (int)(microtime(true)*1_000_000_000);
        $start = hrtime(true);
        $status = 500;
        try {
            $response = $next($request);
            $status = $response->getStatusCode();
            return $response;
        } catch (\Throwable $error) {
            $status = $error instanceof ValidationException ? 422 :
                ($error instanceof HttpExceptionInterface ? $error->getStatusCode() : 500);
            throw $error;
        } finally {
            try {
                $route = $request->route();
                $audience = $route?->parameter('audience');
                $this->telemetry->emit(
                    RequestTelemetry::group((string)($route?->uri() ?? ''), is_string($audience)?$audience:null),
                    $request->method(), $status, $wall, hrtime(true)-$start
                );
            } catch (\Throwable) {
                // Preserve application response and original exception.
            }
        }
    }
}
