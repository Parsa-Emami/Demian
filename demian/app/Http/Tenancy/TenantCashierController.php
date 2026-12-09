<?php
declare(strict_types=1);
namespace App\Http\Tenancy;
use App\Application\Tenancy\ContextDenied;
use App\Infrastructure\Tenancy\DatabaseTenantCashier;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;

final readonly class TenantCashierController
{
    public function __construct(private TenantRequestContext $requests,private DatabaseTenantCashier $cashiers) {}
    public function __invoke(Request $request): Response
    {
        $headers=['Cache-Control'=>'private, no-store, max-age=0','Vary'=>'Authorization, Host','X-Content-Type-Options'=>'nosniff','Content-Security-Policy'=>"default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",'Referrer-Policy'=>'no-referrer','X-Frame-Options'=>'DENY'];
        try {
            $host=$this->requests->validatedHost($request);$values=$request->headers->all('authorization');
            if (count($values)!==1 || !preg_match('/\ABearer ([0-9a-f]{64})\z/D',$values[0],$match) || $request->query->count()!==0) throw new ContextDenied();
            if ($request->isMethod('GET')) {
                $data=$this->cashiers->dashboard($host,$match[1]);
                return $request->expectsJson()?response()->json($data,200,$headers):response()->view('enterprise.cashier-dashboard',['summary'=>$data],200,$headers);
            }
            if (!$request->isMethod('POST') || !$request->isJson()) throw new ContextDenied();
            $data=$request->json()->all();$action=$data['action']??null;$keys=array_keys($data);sort($keys);
            if ($action==='inspect' && $keys===['action','code'] && is_string($data['code'])) return response()->json($this->cashiers->inspect($host,$match[1],$data['code']),200,$headers);
            if ($action==='redeem' && $keys===['action','code','confirmed','currency','request_key','subtotal_minor','ticket_ref'] && $data['confirmed']===true && is_string($data['code']) && is_string($data['ticket_ref']) && is_int($data['subtotal_minor']) && is_string($data['request_key']) && is_string($data['currency'])) return response()->json($this->cashiers->redeem($host,$match[1],$data['code'],$data['ticket_ref'],$data['subtotal_minor'],$data['request_key'],$data['currency']),200,$headers);
            throw new ContextDenied();
        } catch (ContextDenied) {
            return response()->json(['message'=>'Cashier access unavailable.'],403,$headers);
        } catch (HttpExceptionInterface $e) {
            $status=in_array($e->getStatusCode(),[403,409,422,503],true)?$e->getStatusCode():409;
            return response()->json(['message'=>'Coupon operation unavailable.'],$status,$headers);
        }
    }
}
