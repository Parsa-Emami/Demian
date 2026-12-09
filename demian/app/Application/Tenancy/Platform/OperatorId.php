<?php

declare(strict_types=1);

namespace App\Application\Tenancy\Platform;

use InvalidArgumentException;

final readonly class OperatorId
{
    public function __construct(public string $value)
    {
        if (!preg_match('/\A[0-9a-f]{8}-[0-9a-f]{4}-[47][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\z/D',$value)) throw new InvalidArgumentException('Invalid operator identifier.');
    }
}
