<?php

declare(strict_types=1);

namespace App\Application\Tenancy;

use InvalidArgumentException;

final readonly class HostName
{
    public string $value;

    public function __construct(string $raw)
    {
        $host=strtolower($raw);
        if (strlen($host)>253 || !preg_match('/\A(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z](?:[a-z0-9-]{0,61}[a-z0-9])?\z/D',$host)) {
            throw new InvalidArgumentException('Invalid tenant host.');
        }
        $this->value=$host;
    }
}
