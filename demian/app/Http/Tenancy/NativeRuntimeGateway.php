<?php
declare(strict_types=1);
namespace App\Http\Tenancy;

use App\Application\Tenancy\ContextDenied;
use App\Application\Tenancy\HostName;
use App\Infrastructure\Tenancy\DatabasePlayerBoundary;
use App\Infrastructure\Tenancy\LegacyHostBoundary;
use App\Infrastructure\Tenancy\NativeSettlement;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Symfony\Component\HttpFoundation\Response;

final readonly class NativeRuntimeGateway
{
    public const HEADERS=['Cache-Control'=>'private, no-store, max-age=0','Vary'=>'Host, Authorization','X-Content-Type-Options'=>'nosniff','X-Frame-Options'=>'DENY','Referrer-Policy'=>'no-referrer','Content-Security-Policy'=>"default-src 'none'; frame-ancestors 'none'; base-uri 'none'"];
    public function __construct(private TenantRequestContext $context,private NativePlayerController $native,private PlayerBoundaryController $boundary,private DatabasePlayerBoundary $players,private NativeSettlement $settlement) {}
    public function __invoke(Request $request,string $audience,string $operation): Response
    {
        try {
            if (!app()->environment('testing') || config('dea-native-runtime.fixture_enabled')!==true || config('dea-native-plane.fixture_enabled')!==true || !LegacyHostBoundary::enabled()) throw new ContextDenied();
            if (!$request->isMethod('POST') || $request->query->count()!==0 || strlen($request->getContent())>($audience==='player'&&$operation==='turn-complete'?262144:65536) || $request->headers->has('cookie')) throw new ContextDenied();
            $host=(new HostName($this->context->validatedHost($request)))->value;
            LegacyHostBoundary::permitProvisioning(new HostName($host));
            $origin=$request->headers->all('origin');
            if ($origin!==[] && $origin!==['https://'.$host]) throw new ContextDenied();
            $auth=$request->headers->all('authorization');
            if (count($auth)!==1 || !preg_match('/\ABearer ([a-f0-9]{64})\z/D',$auth[0],$match)) throw new ContextDenied();
            $token=$match[1];
            // No caller-supplied tenant selectors or secret-derived log/cache keys.
            $limit='native-runtime:'.hash('sha256',$host.'|'.$request->ip().'|'.$audience);
            if (RateLimiter::tooManyAttempts($limit,120)) return response()->json(['message'=>'Request limit reached.'],429,self::HEADERS+['Retry-After'=>(string)RateLimiter::availableIn($limit)]);
            RateLimiter::hit($limit,60);
            if ($audience==='player') {
                if (in_array($operation,['exchange','revoke','check-in'],true)) return ($this->boundary)($request,$operation);
                if (in_array($operation,['profile','catalog','start','complete','ranking','coupons','recovery-code','recover','turn-catalog','turn-start','turn-complete'],true)) return ($this->native)($request,$operation);
                throw new ContextDenied();
            }
            if ($audience!=='staff' || !$request->isJson()) throw new ContextDenied();
            $body=json_decode($request->getContent(),true,8,JSON_THROW_ON_ERROR);
            if (!is_array($body)) throw new ContextDenied();
            $keys=array_keys($body);sort($keys);
            $result=match($operation) {
                'register'=>$keys===['password'] && is_string($body['password'])
                    ?$this->players->registerPlayer($host,$token,$body['password']):throw new ContextDenied(),
                'recover-player'=>$keys===['membership','password'] && is_string($body['membership']) && is_string($body['password'])
                    ?['enrollment'=>$this->players->recoverPlayer($host,$token,$body['password'],$body['membership'])]:throw new ContextDenied(),
                'finalize'=>$keys===['branch_ref','competition'] && is_string($body['branch_ref']) && is_string($body['competition'])
                    ?$this->settlement->finalize($host,$token,$body['competition'],$body['branch_ref']):throw new ContextDenied(),
                'reconcile'=>$keys===['competition'] && is_string($body['competition'])
                    ?$this->settlement->reconcile($host,$token,$body['competition']):throw new ContextDenied(),
                'redeem'=>$keys===['coupon','currency','request','subtotal'] && is_string($body['coupon']) && is_string($body['currency']) && is_string($body['request']) && is_int($body['subtotal'])
                    ?$this->publicReceipt($this->settlement->redeem($host,$token,$body['coupon'],$body['request'],$body['subtotal'],$body['currency'])):throw new ContextDenied(),
                default=>throw new ContextDenied(),
            };
            return response()->json($result,200,self::HEADERS);
        } catch (\DomainException|\InvalidArgumentException|\ValueError|\JsonException|\Illuminate\Database\QueryException|\Illuminate\Validation\ValidationException|\Domain\Tenancy\TenantConcurrencyConflict) {
            return response()->json(['message'=>'Native operation unavailable.'],403,self::HEADERS);
        }
    }
    private function publicReceipt(array $receipt): array
    {
        return array_intersect_key($receipt,array_flip(['id','coupon_id','subtotal_minor','discount_minor','currency','redeemed_at','replay']));
    }
}
