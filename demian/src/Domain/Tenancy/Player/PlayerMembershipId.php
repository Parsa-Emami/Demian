<?php

declare(strict_types=1);

namespace Domain\Tenancy\Player;

use InvalidArgumentException;

final readonly class PlayerMembershipId
{
    public function __construct(public string $value)
    {
        if (!preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-[47][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/D', $value)) throw new InvalidArgumentException('Invalid player identity identifier.');
    }

    public function equals(self $other): bool
    {
        return $this->value===$other->value;
    }
}
