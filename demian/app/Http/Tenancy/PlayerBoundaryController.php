<?php
declare(strict_types=1);
namespace App\Http\Tenancy;

use App\Application\Tenancy\ContextDenied;
use App\Infrastructure\Tenancy\DatabasePlayerBoundary;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final readonly class PlayerBoundaryController
{
    public function __construct(private TenantRequestContext $context,private DatabasePlayerBoundary $players) {}
    public function __invoke(Request $request,string $operation): Response
    {
        $headers=['Cache-Control'=>'private, no-store, max-age=0','Vary'=>'Host, Authorization','X-Content-Type-Options'=>'nosniff','X-Frame-Options'=>'DENY','Referrer-Policy'=>'no-referrer','Content-Security-Policy'=>"default-src 'none'; frame-ancestors 'none'; base-uri 'none'"];
        try {
            if (!app()->environment('testing') || config('dea-player-boundary.fixture_enabled')!==true || $request->query->count()!==0 || strlen($request->getContent())>1024) throw new ContextDenied();
            $host=$this->context->validatedHost($request);
            $auth=$request->headers->all('authorization');
            if (count($auth)!==1 || !preg_match('/\ABearer ([a-f0-9]{64})\z/D',$auth[0],$match)) throw new ContextDenied();
            $token=$match[1];
            if (in_array($operation,['exchange','revoke','rewards'],true)) {
                if ($request->getContent()!=='' || !$request->isMethod($operation==='rewards'?'GET':'POST')) throw new ContextDenied();
                $result=match($operation){
                    'exchange'=>['token'=>$this->players->exchange($host,$token)],
                    'rewards'=>['rewards'=>$this->players->rewards($host,$token)],
                    'revoke'=>$this->revoke($host,$token),
                };
            } else {
                if (!$request->isMethod('POST') || !$request->isJson()) throw new ContextDenied();
                $body=json_decode($request->getContent(),true,8,JSON_THROW_ON_ERROR);
                if ($operation==='submit-run') {
                    if (!is_array($body) || count($body)!==2 || !isset($body['competition'],$body['run']) || !is_string($body['competition']) || !is_string($body['run'])) throw new ContextDenied();
                    return response()->json($this->players->submitVerifiedRun($host,$token,$body['competition'],$body['run']),200,$headers);
                }
                $key=match($operation){'check-in'=>'qr','leaderboard'=>'competition',default=>throw new ContextDenied()};
                if (!is_array($body) || array_keys($body)!==[$key] || !is_string($body[$key])) throw new ContextDenied();
                $result=match($operation){'check-in'=>$this->players->checkIn($host,$token,$body[$key]),'leaderboard'=>$this->players->leaderboard($host,$token,$body[$key])};
            }
            return response()->json($result,200,$headers);
        } catch (\DomainException|\InvalidArgumentException|\ValueError|\JsonException|\Illuminate\Database\QueryException|\Domain\Tenancy\TenantConcurrencyConflict) {
            return response()->json(['message'=>'Player resource unavailable.'],403,$headers);
        }
    }
    private function revoke(string $host,#[\SensitiveParameter] string $token): array
    {
        $this->players->revoke($host,$token);
        return ['revoked'=>true];
    }
}
