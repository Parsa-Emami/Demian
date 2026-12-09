<?php
declare(strict_types=1);

return [
    'enabled' => filter_var(env('DEMIAN_DEA60_ENABLED', false), FILTER_VALIDATE_BOOL),
    'namespace' => env('DEMIAN_DEA60_NAMESPACE', ''),
];
