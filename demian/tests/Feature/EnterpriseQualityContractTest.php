<?php
declare(strict_types=1);

namespace Tests\Feature;

use Illuminate\Contracts\Debug\ExceptionHandler;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Request;
use Tests\TestCase;

final class EnterpriseQualityContractTest extends TestCase
{
    use RefreshDatabase;

    public function test_readiness_is_minimal_and_uncacheable(): void
    {
        $response=$this->getJson('/api/v1/arcade/health')->assertOk();
        $response->assertExactJson(['status'=>'ok','release'=>'local']);
        self::assertStringContainsString('no-store',(string)$response->headers->get('Cache-Control'));
        self::assertSame('nosniff',$response->headers->get('X-Content-Type-Options'));
    }

    public function test_database_failure_before_controller_is_redacted_and_scoped(): void
    {
        config(['app.debug'=>false]);
        $error=new QueryException('private-host','select secret from private_table',[],new \PDOException('private-password'));
        $handler=app(ExceptionHandler::class);
        $response=$handler->render(Request::create('/api/v1/arcade/health','GET',[],[],[],['HTTP_ACCEPT'=>'application/json']),$error);
        self::assertSame(503,$response->getStatusCode());
        self::assertSame(['status'=>'unavailable','release'=>'local'],json_decode($response->getContent(),true,512,JSON_THROW_ON_ERROR));
        self::assertStringContainsString('no-store',(string)$response->headers->get('Cache-Control'));
        self::assertStringNotContainsString('private-',$response->getContent());
        $other=$handler->render(Request::create('/api/v1/arcade/rules','GET',[],[],[],['HTTP_ACCEPT'=>'application/json']),$error);
        self::assertSame(500,$other->getStatusCode());
    }
}
