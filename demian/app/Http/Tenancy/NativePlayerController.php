<?php
declare(strict_types=1);
namespace App\Http\Tenancy;

use App\Application\Tenancy\ContextDenied;
use App\Infrastructure\Tenancy\DatabasePlayerBoundary;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final readonly class NativePlayerController
{
    public function __construct(private TenantRequestContext $context,private DatabasePlayerBoundary $players) {}
    public function __invoke(Request $request,string $operation): Response
    {
        $headers=['Cache-Control'=>'private, no-store, max-age=0','Vary'=>'Host, Authorization','X-Content-Type-Options'=>'nosniff','X-Frame-Options'=>'DENY','Referrer-Policy'=>'no-referrer','Content-Security-Policy'=>"default-src 'none'; frame-ancestors 'none'; base-uri 'none'"];
        try {
            if (!app()->environment('testing') || config('dea-native-plane.fixture_enabled')!==true || !$request->isMethod('POST') || $request->query->count()!==0 || strlen($request->getContent())>($operation==='turn-complete'?262144:65536)) throw new ContextDenied();
            $host=$this->context->validatedHost($request);
            $auth=$request->headers->all('authorization');
            if (count($auth)!==1 || !preg_match('/\ABearer ([a-f0-9]{64})\z/D',$auth[0],$m)) throw new ContextDenied();
            $token=$m[1];
            if (in_array($operation,['recovery-code','recover','coupons','catalog','turn-catalog'],true)) {
                if ($request->getContent()!=='') throw new ContextDenied();
                $result=match($operation) {
                    'recover'=>['token'=>$this->players->nativeRecover($host,$token)],
                    'recovery-code'=>['recovery_code'=>$this->players->nativeRecoveryCode($host,$token)],
                    'coupons'=>['coupons'=>$this->players->nativeCoupons($host,$token)],
                    'catalog'=>$this->players->nativeCatalog($host,$token),
                    'turn-catalog'=>$this->players->nativeTurnCatalog($host,$token),
                };
            } else {
                if (!$request->isJson()) throw new ContextDenied();
                $body=json_decode($request->getContent(),true,16,JSON_THROW_ON_ERROR);
                if (!is_array($body)) throw new ContextDenied();
                $keys=array_keys($body);sort($keys);
                $result=match($operation) {
                    'profile'=>$keys===['accepted','display_name','policy'] && is_bool($body['accepted']) && is_string($body['display_name']) && is_string($body['policy'])
                        ?$this->players->nativeProfile($host,$token,$body['display_name'],$body['policy'],$body['accepted']):throw new ContextDenied(),
                    'ranking'=>$keys===['competition'] && is_string($body['competition'])
                        ?$this->players->nativeRanking($host,$token,$body['competition']):throw new ContextDenied(),
                    'turn-start'=>$keys===['game','gameplay','request'] && is_string($body['game']) && is_bool($body['gameplay']) && is_string($body['request'])
                        ?$this->players->nativeTurnStart($host,$token,$body['game'],$body['gameplay'],$body['request']):throw new ContextDenied(),
                    'turn-complete'=>($keys===['actions','run','ticks'] || $keys===['frames','run','ticks']) && is_string($body['run']) && is_int($body['ticks']) && is_array($body[$keys[0]])
                        ?$this->players->nativeTurnComplete($host,$token,$body['run'],$body['ticks'],$keys[0],$body[$keys[0]]):throw new ContextDenied(),
                    'start'=>$keys===['character','competition','request','width'] && is_string($body['character']) && is_string($body['competition']) && is_string($body['request']) && is_int($body['width'])
                        ?$this->players->nativeStart($host,$token,$body['competition'],$body['request'],$body['character'],$body['width']):throw new ContextDenied(),
                    'complete'=>$keys===['run','ticks','transitions'] && is_string($body['run']) && is_int($body['ticks']) && is_array($body['transitions'])
                        ?$this->players->nativeComplete($host,$token,$body['run'],$body['ticks'],$body['transitions']):throw new ContextDenied(),
                    default=>throw new ContextDenied(),
                };
            }
            return response()->json($result,200,$headers);
        } catch (\DomainException|\InvalidArgumentException|\ValueError|\JsonException|\Illuminate\Database\QueryException|\Illuminate\Validation\ValidationException|\Symfony\Component\HttpKernel\Exception\HttpExceptionInterface) {
            return response()->json(['message'=>'Native player operation unavailable.'],403,$headers);
        }
    }
}
