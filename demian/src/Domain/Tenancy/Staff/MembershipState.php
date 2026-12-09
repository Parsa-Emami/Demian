<?php

declare(strict_types=1);

namespace Domain\Tenancy\Staff;

enum MembershipState: string
{
    case Invited = 'invited';
    case Active = 'active';
    case Suspended = 'suspended';
    case Revoked = 'revoked';

    public function allows(self $next): bool
    {
        return match ($this) {
            self::Invited => in_array($next,[self::Active,self::Revoked],true),
            self::Active => in_array($next,[self::Suspended,self::Revoked],true),
            self::Suspended => in_array($next,[self::Active,self::Revoked],true),
            self::Revoked => false,
        };
    }
}
