<?php
declare(strict_types=1);

namespace Tests\Feature;

use App\Services\Observability\RequestTelemetry;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Route;
use Tests\TestCase;

final class EnterpriseObservabilityTest extends TestCase
{
    public function test_payload_has_only_bounded_dimensions_and_server_generated_ids(): void
    {
        $a=RequestTelemetry::payload('tenant-private-123','PRIVATE_METHOD',999,100,999_000_000_000);
        $span=$a['resourceSpans'][0]['scopeSpans'][0]['spans'][0];
        self::assertSame('other',$span['name']);
        self::assertSame('300000000100',$span['endTimeUnixNano']);
        self::assertSame(2,$span['status']['code']);
        self::assertMatchesRegularExpression('/^[a-f0-9]{32}$/D',$span['traceId']);
        self::assertMatchesRegularExpression('/^[a-f0-9]{16}$/D',$span['spanId']);
        self::assertStringNotContainsString('tenant-private-123',json_encode($a,JSON_THROW_ON_ERROR));
        self::assertStringNotContainsString('PRIVATE_METHOD',json_encode($a,JSON_THROW_ON_ERROR));
        self::assertSame('native_other',RequestTelemetry::group('api/v1/native/{audience}/{operation}','private-tenant'));
        self::assertSame('native_player',RequestTelemetry::group('api/v1/native/{audience}/{operation}','player'));
    }

    public function test_opt_in_export_is_redacted_and_never_changes_response(): void
    {
        config(['dea-observability.enabled'=>true]);
        Http::fake(['http://otel-collector:4318/v1/traces'=>Http::response([],503)]);
        Route::get('/dea59-probe/{private}',fn()=>response()->json(['ok'=>true],202));
        $this->withHeaders(['Authorization'=>'Bearer private-bearer','traceparent'=>'00-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa-bbbbbbbbbbbbbbbb-01'])
            ->getJson('/dea59-probe/private-path?secret=private-query')->assertStatus(202);
        Http::assertSentCount(1);
        Http::assertSent(function ($request) {
            $body=$request->body();
            return $request->url()==='http://otel-collector:4318/v1/traces'
                && !str_contains($body,'private-') && !str_contains($body,'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa')
                && $request['resourceSpans'][0]['scopeSpans'][0]['spans'][0]['name']==='other';
        });
    }

    public function test_disabled_or_unapproved_destination_never_exports(): void
    {
        Http::fake();
        Route::get('/dea59-disabled',fn()=>response('ok'));
        config(['dea-observability.enabled'=>false]);
        $this->get('/dea59-disabled')->assertOk();
        config(['dea-observability.enabled'=>true,'dea-observability.endpoint'=>'http://unapproved.example/v1/traces']);
        $this->get('/dea59-disabled')->assertOk();
        Http::assertNothingSent();
    }
}
