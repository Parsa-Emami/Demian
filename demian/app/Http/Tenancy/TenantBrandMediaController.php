<?php
declare(strict_types=1);
namespace App\Http\Tenancy;

use App\Application\Tenancy\ContextDenied;
use App\Infrastructure\Tenancy\DatabaseBrandMedia;
use App\Infrastructure\Tenancy\BrandMedia\SafeBrandImage;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final readonly class TenantBrandMediaController
{
    public function __construct(private TenantRequestContext $requests,private DatabaseBrandMedia $media) {}
    public function __invoke(Request $request): Response
    {
        $headers=['Cache-Control'=>'private, no-store, max-age=0','Vary'=>'Authorization, Host','X-Content-Type-Options'=>'nosniff','Content-Security-Policy'=>"default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",'Referrer-Policy'=>'no-referrer','X-Frame-Options'=>'DENY'];
        try {
            if (!app()->environment('testing') || config('dea-branding.media_fixture_enabled')!==true || $request->query->count()!==0 || strlen($request->getContent())>710000) throw new ContextDenied();
            $host=$this->requests->validatedHost($request);$values=$request->headers->all('authorization');
            if (count($values)!==1 || !preg_match('/\ABearer ([0-9a-f]{64})\z/D',$values[0],$m)) throw new ContextDenied();
            if ($request->isMethod('GET') && $request->getContent()==='') return response()->json($this->media->preview($host,$m[1]),200,$headers);
            if (!$request->isMethod('POST') || !$request->isJson()) throw new ContextDenied();
            $data=$request->json()->all();$keys=array_keys($data);sort($keys);
            if (($data['action']??null)==='upload' && $keys===['action','attested','base64','id','mime','rights_digest'] &&
                is_bool($data['attested']) && is_string($data['base64']) && strlen($data['base64'])<=4*ceil(SafeBrandImage::MAX_INPUT/3) &&
                is_string($data['id']) && is_string($data['mime']) && is_string($data['rights_digest'])) {
                $bytes=base64_decode($data['base64'],true);
                if ($bytes===false || base64_encode($bytes)!==$data['base64']) throw new ContextDenied();
                return response()->json($this->media->upload($host,$m[1],$data['id'],$data['mime'],$bytes,$data['rights_digest'],$data['attested']),200,$headers);
            }
            if (($data['action']??null)==='select' && $keys===['action','asset_id','brand_revision','font','revision'] &&
                ($data['asset_id']===null || is_string($data['asset_id'])) && is_int($data['brand_revision']) && is_int($data['revision']) && is_string($data['font'])) return response()->json($this->media->select($host,$m[1],$data['revision'],$data['brand_revision'],$data['asset_id'],$data['font']),200,$headers);
            throw new ContextDenied();
        } catch (\DomainException|\InvalidArgumentException|\ValueError|\JsonException|\TypeError|\Domain\Tenancy\TenantConcurrencyConflict) {
            return response()->json(['message'=>'Media unavailable.'],403,$headers);
        }
    }
}
