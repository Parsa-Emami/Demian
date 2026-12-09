<?php

namespace App\Application\Contracts;

interface Query
{
    public const KIND = 'query';

    public static function contractId(): string;
}
