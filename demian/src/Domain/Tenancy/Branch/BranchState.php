<?php

declare(strict_types=1);

namespace Domain\Tenancy\Branch;

enum BranchState: string
{
    case Pending = 'pending';
    case Active = 'active';
    case Suspended = 'suspended';
    case Archived = 'archived';

    public function allows(self $next): bool
    {
        return match ($this) {
            self::Pending => in_array($next,[self::Active,self::Archived],true),
            self::Active => $next === self::Suspended,
            self::Suspended => in_array($next,[self::Active,self::Archived],true),
            self::Archived => false,
        };
    }
}
