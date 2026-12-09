<?php
declare(strict_types=1);

return [
    // Existing single-cafe installations keep their current behavior until an
    // operator verifies the canonical origin and explicitly enables isolation.
    'enabled'=>env('DEA_LEGACY_BOUNDARY_ENABLED',false),
    'hosts'=>explode(',',(string)env('DEA_LEGACY_HOSTS','')),
];
