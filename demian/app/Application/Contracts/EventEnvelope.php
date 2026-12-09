<?php

namespace App\Application\Contracts;

use DateTimeImmutable;
use DateTimeZone;
use Domain\Shared\DomainEvent;
use InvalidArgumentException;

final readonly class EventEnvelope
{
    public function __construct(
        public string $eventId,
        public DateTimeImmutable $occurredAt,
        public DomainEvent $message,
        public string $correlationId,
    ) {
        foreach ([$eventId, $correlationId] as $identifier) {
            if (!preg_match('/^[A-Za-z0-9_-]{1,128}$/D', $identifier)) {
                throw new InvalidArgumentException('Invalid event metadata identifier.');
            }
        }
    }

    public function toArray(): array
    {
        return ['event_id' => $this->eventId,
            'type' => $this->message::contractId(),
            'occurred_at' => $this->occurredAt->setTimezone(new DateTimeZone('UTC'))->format('Y-m-d\TH:i:s.u\Z'),
            'correlation_id' => $this->correlationId,
            'payload' => $this->message->payload()];
    }
}
