<?php

namespace App\Application\Contracts;

enum ErrorCode: string
{
    case InvalidInput = 'invalid_input';
    case Forbidden = 'forbidden';
    case NotFound = 'not_found';
    case Conflict = 'conflict';
    case Unavailable = 'unavailable';
}
