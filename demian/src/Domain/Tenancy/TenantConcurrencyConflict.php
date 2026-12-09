<?php

declare(strict_types=1);

namespace Domain\Tenancy;

use RuntimeException;

final class TenantConcurrencyConflict extends RuntimeException {}
