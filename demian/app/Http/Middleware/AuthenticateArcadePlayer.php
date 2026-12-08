<?php

namespace App\Http\Middleware;

use App\Models\ArcadePlayer;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final class AuthenticateArcadePlayer
{
    public function handle(Request $request, Closure $next): Response
    {
        $headers = $request->headers->all('authorization');
        abort_unless(count($headers) === 1 && is_string($headers[0])
            && preg_match('/\ABearer ([A-Za-z0-9]{64})\z/iD', $headers[0], $matches) === 1,
            401, 'Invalid player token.');
        $token = $matches[1];
        $player = ArcadePlayer::query()->where('token_hash', hash('sha256', $token))
            ->where('token_expires_at', '>', now())->first();
        abort_unless($player, 401, 'Invalid player token.');
        $request->attributes->set('arcade_player', $player);

        return $next($request);
    }
}
