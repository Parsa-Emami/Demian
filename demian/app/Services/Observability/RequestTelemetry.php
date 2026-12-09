<?php
declare(strict_types=1);

namespace App\Services\Observability;

use Illuminate\Support\Facades\Http;

final class RequestTelemetry
{
    public const GROUPS = ['health', 'legacy_run', 'legacy_account', 'legacy_rewards', 'legacy_read', 'native_player', 'native_staff', 'native_other', 'other'];
    private const METHODS = ['GET','POST','PUT','PATCH','DELETE','HEAD','OPTIONS'];

    public static function group(string $template, ?string $audience): string
    {
        if ($template === 'api/v1/native/{audience}/{operation}') {
            return match ($audience) { 'player' => 'native_player', 'staff' => 'native_staff', default => 'native_other' };
        }
        if (!str_starts_with($template, 'api/v1/arcade/')) return 'other';
        $path = substr($template, strlen('api/v1/arcade/'));
        return match (true) {
            $path === 'health' => 'health',
            str_contains($path, 'coupons') => 'legacy_rewards',
            preg_match('~^(runs|turn-runs)(/|$)~D', $path) === 1 => 'legacy_run',
            preg_match('~^players?(/|$)~D', $path) === 1 => 'legacy_account',
            default => 'legacy_read',
        };
    }

    public static function payload(string $group, string $method, int $status, int $startNs, int $durationNs): array
    {
        $group = in_array($group, self::GROUPS, true) ? $group : 'other';
        $method = in_array($method, self::METHODS, true) ? $method : 'OTHER';
        $status = $status >= 100 && $status <= 599 ? $status : 500;
        $durationNs = max(0, min(300_000_000_000, $durationNs));
        $startNs = max(1, $startNs);
        $attr = static fn(string $key, string $value): array => ['key'=>$key,'value'=>['stringValue'=>$value]];
        return ['resourceSpans'=>[[
            'resource'=>['attributes'=>[$attr('service.name','demian-api')]],
            'scopeSpans'=>[[
                'scope'=>['name'=>'demian.dea59','version'=>'1'],
                'spans'=>[[
                    // OTLP JSON uses hexadecimal IDs. Never trust inbound trace context.
                    'traceId'=>bin2hex(random_bytes(16)), 'spanId'=>bin2hex(random_bytes(8)),
                    'name'=>$group, 'kind'=>2, 'startTimeUnixNano'=>(string)$startNs,
                    'endTimeUnixNano'=>(string)($startNs+$durationNs),
                    'attributes'=>[
                        $attr('http.request.method',$method),
                        ['key'=>'http.response.status_code','value'=>['intValue'=>(string)$status]],
                        $attr('demian.request.class',str_starts_with($group,'native_')?'native':(str_starts_with($group,'legacy_')?'legacy':'platform')),
                    ],
                    'status'=>['code'=>$status>=500?2:1],
                ]],
            ]],
        ]]];
    }

    public function emit(string $group, string $method, int $status, int $startNs, int $durationNs): void
    {
        if (config('dea-observability.enabled') !== true) return;
        // Only explicitly allowed private laboratory/cluster DNS name. TLS/mTLS adapter is a future deployment task.
        if (config('dea-observability.endpoint') !== 'http://otel-collector:4318/v1/traces') return;
        try {
            Http::connectTimeout(0.05)->timeout(0.15)
                ->withOptions(['allow_redirects'=>false])
                ->asJson()->post('http://otel-collector:4318/v1/traces', self::payload($group,$method,$status,$startNs,$durationNs));
        } catch (\Throwable) {
            // No retries, no sensitive error payload, never fail business request for telemetry.
        }
    }
}
