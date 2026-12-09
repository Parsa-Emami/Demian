<?php
declare(strict_types=1);
namespace App\Http\Tenancy;

use App\Application\Tenancy\ContextDenied;
use App\Infrastructure\Tenancy\DatabaseTenantConfiguration;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final readonly class TenantConfigurationController
{
    public function __construct(private TenantRequestContext $requests,private DatabaseTenantConfiguration $config) {}
    public function __invoke(Request $request): Response
    {
        $headers=['Cache-Control'=>'private, no-store, max-age=0','Vary'=>'Authorization, Host','X-Content-Type-Options'=>'nosniff','Content-Security-Policy'=>"default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",'Referrer-Policy'=>'no-referrer','X-Frame-Options'=>'DENY'];
        try {
            if (!app()->environment('testing') || config('demian-coupons.dea24_fixture_enabled')!==true || $request->query->count()!==0 || strlen($request->getContent())>4096) throw new ContextDenied();
            $host=$this->requests->validatedHost($request);
            $values=$request->headers->all('authorization');
            if (count($values)!==1 || !preg_match('/\ABearer ([0-9a-f]{64})\z/D',$values[0],$m)) throw new ContextDenied();
            if ($request->isMethod('GET') && $request->getContent()==='') return response()->json($this->config->read($host,$m[1]),200,$headers);
            if (!$request->isMethod('POST') || !$request->isJson()) throw new ContextDenied();
            $data=$request->json()->all();$keys=array_keys($data);sort($keys);
            if (($data['action']??null)==='update' && $keys===['action','flags','locale','revision','timezone'] && is_array($data['flags']) && is_string($data['locale']) && is_string($data['timezone']) && is_int($data['revision'])) return response()->json($this->config->update($host,$m[1],$data['locale'],$data['timezone'],$data['flags'],$data['revision']),200,$headers);
            if (($data['action']??null)==='rollback' && $keys===['action','revision','target_revision'] && is_int($data['revision']) && is_int($data['target_revision'])) return response()->json($this->config->rollback($host,$m[1],$data['target_revision'],$data['revision']),200,$headers);
            throw new ContextDenied();
        } catch (\DomainException|\InvalidArgumentException|\ValueError|\Domain\Tenancy\TenantConcurrencyConflict) {
            return response()->json(['message'=>'Configuration unavailable.'],403,$headers);
        }
    }
}
