<?php
declare(strict_types=1);
namespace Domain\Tenancy\Subscription;

use DateTimeImmutable;
use DateTimeZone;
use DomainException;

final readonly class UsagePeriod
{
    private function __construct(public int $index,public DateTimeImmutable $startsAt,public DateTimeImmutable $endsAt) {}

    public static function at(CommercialPlanTerms $terms,DateTimeImmutable $anchor,DateTimeImmutable $at): self
    {
        $anchor=$anchor->setTimezone(new DateTimeZone('UTC'));
        $at=$at->setTimezone(new DateTimeZone('UTC'));
        if ($at<$anchor) throw new DomainException('Usage precedes assignment.');
        $start=$anchor;
        for ($i=1;$i<=120;$i++) {
            $end=$terms->boundary($anchor,$i);
            if ($at<$end) return new self($i,$start,$end);
            $start=$end;
        }
        throw new DomainException('Usage window exceeds supported horizon.');
    }
}
