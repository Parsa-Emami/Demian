<?php

declare(strict_types=1);

namespace Domain\Tenancy;

use InvalidArgumentException;

final readonly class OrganizationName
{
    public function __construct(public string $value)
    {
        if ($value !== trim($value) || !preg_match('/\A[^\p{Cc}\p{Zl}\p{Zp}]{1,160}\z/u', $value)
            || !preg_match('/[\p{L}\p{N}]/u', $value)
            || preg_match('/[\x{202A}-\x{202E}\x{2066}-\x{2069}]/u', $value)) {
            throw new InvalidArgumentException('Invalid organization display name.');
        }
    }
}
