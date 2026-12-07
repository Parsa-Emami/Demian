<?php

namespace App\Application\Contracts;

interface Command
{
    public const KIND = 'command';

    public static function contractId(): string;
}
