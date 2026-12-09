<?php

namespace Domain\Shared;

interface DomainEvent
{
    public static function contractId(): string;

    public function payload(): array;
}
