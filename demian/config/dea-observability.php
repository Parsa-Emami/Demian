<?php
declare(strict_types=1);

return [
    'enabled' => filter_var(env('DEMIAN_DEA59_ENABLED', false), FILTER_VALIDATE_BOOL),
    // Fixed private collector name; no request-derived destinations, headers or credentials.
    'endpoint' => env('DEMIAN_DEA59_OTLP_ENDPOINT', 'http://otel-collector:4318/v1/traces'),
];
