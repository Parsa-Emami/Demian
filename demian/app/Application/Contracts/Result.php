<?php

namespace App\Application\Contracts;

use LogicException;

final readonly class Result
{
    private function __construct(private ?array $payload, private ?ErrorCode $error) {}

    public static function success(array $payload): self
    {
        return new self($payload, null);
    }

    public static function failure(ErrorCode $error): self
    {
        return new self(null, $error);
    }

    public function isSuccess(): bool
    {
        return $this->error === null;
    }

    public function error(): ?ErrorCode
    {
        return $this->error;
    }

    public function value(): array
    {
        return $this->payload ?? throw new LogicException('Failed result has no payload.');
    }

    public function toArray(): array
    {
        return ['ok' => $this->isSuccess(), 'data' => $this->payload, 'error' => $this->error?->value];
    }
}
