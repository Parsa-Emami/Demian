<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final class LimitArcadePayload
{
    public function handle(Request $request, Closure $next): Response
    {
        // Reject declared oversize before materializing the request body.
        $length = $request->headers->all('content-length');
        abort_if(count($length) > 1 || ($length !== [] &&
            (!is_string($length[0]) || !ctype_digit($length[0]))), 400, 'Invalid content length.');
        abort_if($length !== [] && (float) $length[0] > 262144, 413, 'Arcade payload exceeds 256 KiB.');
        abort_if(strlen($request->getContent()) > 262144, 413, 'Arcade payload exceeds 256 KiB.');
        $response = $next($request);
        $response->headers->set('Cache-Control', 'no-store');
        $response->headers->set('X-Content-Type-Options', 'nosniff');

        return $response;
    }
}
