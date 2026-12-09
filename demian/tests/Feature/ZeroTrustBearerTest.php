<?php
declare(strict_types=1);
namespace Tests\Feature;

use App\Application\Tenancy\ContextDenied;
use App\Http\Tenancy\TenantRequestContext;
use App\Infrastructure\Tenancy\DatabasePlayerBoundary;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Request;
use Tests\Support\Dea21Fixture as F;
use Tests\Support\NativeSettlementFixture as N;
use Tests\TestCase;

final class ZeroTrustBearerTest extends TestCase
{
    use RefreshDatabase;

    public function test_strict_bearer_envelope_accepts_exact_host_and_denies_ambiguous_transport(): void
    {
        $context=app(TenantRequestContext::class);$token=str_repeat('a',64);
        $request=fn()=>Request::create('https://tenant.example.test/path','POST',[],[],[],['HTTP_AUTHORIZATION'=>'Bearer '.$token]);
        self::assertSame(['tenant.example.test',$token],$context->bearer($request()));
        $r=$request();$r->headers->set('Origin','https://tenant.example.test');
        self::assertSame(['tenant.example.test',$token],$context->bearer($r));
        $invalid=[
            ['Authorization',['Bearer '.$token,'Bearer '.$token]],
            ['Authorization','Bearer  '.$token],['Authorization','Bearer '.strtoupper($token)],
            ['Authorization','Basic '.$token],['Authorization','Bearer '.$token.', Bearer '.$token],
            ['Host',['tenant.example.test','other.example.test']],['Origin','https://other.example.test'],
            ['Origin','http://tenant.example.test'],['Origin','null'],['Cookie','legacy=fixture'],
            ['X-HTTP-Method-Override','GET'],['X-Forwarded-Host','other.example.test'],
            ['X-Tenant-Id','attacker'],['X-Branch-Id','attacker'],
        ];
        foreach ($invalid as [$name,$value]) {
            $r=$request();$r->headers->set($name,$value);
            try {$context->bearer($r);self::fail('Invalid transport accepted: '.$name);}
            catch(ContextDenied $e){self::assertInstanceOf(ContextDenied::class,$e);}
        }
        $r=$request();$r->query->set('other','value');
        try {$context->bearer($r);self::fail('Unexpected query accepted.');}
        catch(ContextDenied $e){self::assertInstanceOf(ContextDenied::class,$e);}
    }

    public function test_all_native_entry_paths_deny_foreign_origin_and_cookie_without_consuming_enrollment(): void
    {
        N::enable();[$a,$owner]=F::tenant(1);[$b,$other]=F::tenant(2);
        config(['dea-native-runtime.fixture_enabled'=>true]);
        $host=$a->host->value;$players=app(DatabasePlayerBoundary::class);
        $enrollment=$players->registerPlayer($host,$owner,F::PASSWORD)['enrollment'];
        $headers=['Authorization'=>'Bearer '.$enrollment];
        $old='https://'.$host.'/_dea-closure02/player/exchange';
        $native='https://'.$host.'/api/v1/native/player/exchange';
        foreach ([$old,$native] as $url) {
            $this->post($url,[],$headers+['Origin'=>'https://'.$b->host->value])->assertForbidden()->assertHeaderMissing('Set-Cookie');
            $this->post($url,[],$headers+['Cookie'=>'legacy=fixture'])->assertForbidden();
            $this->post($url,[],$headers+['X-HTTP-Method-Override'=>'POST'])->assertForbidden();
            $this->post($url.'?ignored=1',[],$headers)->assertForbidden();
        }
        $this->post('https://'.$b->host->value.'/_dea-closure02/player/exchange',[],$headers)->assertForbidden();
        $session=$this->post($old,[],$headers+['Origin'=>'https://'.$host])->assertOk()->json('token');
        self::assertIsString($session);self::assertMatchesRegularExpression('/^[a-f0-9]{64}$/',$session);
        $this->post($native,[],$headers)->assertForbidden();
        $body=['display_name'=>'Fixture player','policy'=>'native-fixture-v1','accepted'=>true];
        $profile='https://'.$host.'/_dea-closure02b/player/profile';
        $auth=['Authorization'=>'Bearer '.$session];
        $this->postJson($profile,$body,$auth+['Origin'=>'https://'.$b->host->value])->assertForbidden();
        $this->postJson($profile,$body,$auth+['Cookie'=>'legacy=fixture'])->assertForbidden();
        $this->postJson($profile,$body+['tenant_id'=>$b->tenantId->value],$auth)->assertForbidden();
        $this->postJson($profile,$body,$auth+['Origin'=>'https://'.$host])->assertOk()->assertJsonPath('display_name','Fixture player');
        $this->post('https://'.$host.'/api/v1/native/staff/reconcile',[],$auth)->assertForbidden();
        $this->post('https://'.$host.'/api/v1/native/player/unknown',[],$auth)->assertForbidden();
    }
}
