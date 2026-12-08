<?php
declare(strict_types=1);

namespace Tests\Feature;

use App\Http\Middleware\AuthenticateArcadePlayer;
use App\Http\Middleware\LimitArcadePayload;
use Illuminate\Http\Request;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;
use Tests\TestCase;

final class EnterpriseSecurityBoundaryTest extends TestCase
{
    private function reject(callable $call, int $status): void
    {
        try { $call(); self::fail('Unsafe request accepted'); }
        catch (HttpExceptionInterface $error) { self::assertSame($status,$error->getStatusCode()); }
    }

    public function test_ambiguous_or_malformed_bearer_is_rejected_before_database(): void
    {
        $middleware=new AuthenticateArcadePlayer();
        $token=str_repeat('a',64);
        foreach ([[],['Basic '.$token],['Bearer '.$token.', Bearer '.$token],
            ['Bearer '.$token,'Bearer '.$token],['Bearer '.str_repeat('!',64)],
            ['Bearer '.$token.' '],['Bearer '.str_repeat('a',63)]] as $headers) {
            $request=Request::create('/api/v1/arcade/player','GET');
            $request->headers->set('authorization',$headers);
            $this->reject(fn()=>$middleware->handle($request,fn()=>self::fail('Authentication bypass')),401);
        }
    }

    public function test_declared_and_actual_payload_limits(): void
    {
        $middleware=new LimitArcadePayload();
        foreach ([['262145',413],['-1',400],['1, 2',400],['abc',400]] as [$length,$status]) {
            $request=Request::create('/api/v1/arcade/runs','POST');
            $request->headers->set('content-length',$length);
            $this->reject(fn()=>$middleware->handle($request,fn()=>self::fail('Size limit bypass')),$status);
        }
        $request=Request::create('/api/v1/arcade/runs','POST',[],[],[],[],str_repeat('x',262145));
        $this->reject(fn()=>$middleware->handle($request,fn()=>self::fail('Actual size bypass')),413);
        $request=Request::create('/api/v1/arcade/runs','POST',[],[],[],[],str_repeat('x',262144));
        $response=$middleware->handle($request,fn()=>response('ok'));
        self::assertSame(200,$response->getStatusCode());
        self::assertStringContainsString('no-store',(string)$response->headers->get('Cache-Control'));
    }
}
