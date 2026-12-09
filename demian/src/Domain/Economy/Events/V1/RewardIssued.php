<?php

namespace Domain\Economy\Events\V1;

use Domain\Shared\DomainEvent;
use InvalidArgumentException;

final readonly class RewardIssued implements DomainEvent
{
    public function __construct(public string $rewardId)
    {
        if ($rewardId === '' || strlen($rewardId) > 128) {
            throw new InvalidArgumentException('Invalid reward identifier.');
        }
    }

    public static function contractId(): string
    {
        return 'economy.reward.issued.v1';
    }

    public function payload(): array
    {
        return ['reward_id' => $this->rewardId];
    }
}
