<?php
declare(strict_types=1);
namespace Tests\Unit;

use DateTimeImmutable;
use Domain\Tenancy\Analytics\EventType;
use Domain\Tenancy\Analytics\EventV1;
use DomainException;
use PHPUnit\Framework\TestCase;

final class AnalyticsEventContractTest extends TestCase
{
    public function test_contract_is_versioned_canonical_and_utc(): void
    {
        $event=new EventV1(EventType::CouponIssued,new DateTimeImmutable('2026-12-08T12:00:00+03:30'),['currency'=>'IRR','amount_minor'=>1000]);
        self::assertSame('tenancy.analytics.event.v1',EventV1::contractId());
        self::assertSame(['schema_version'=>1,'type'=>'coupon.issued','occurred_at'=>'2026-12-08T08:30:00.000000Z','dimensions'=>['amount_minor'=>1000,'currency'=>'IRR']],$event->payload());
        self::assertTrue($event->type->requiresSubject());self::assertTrue($event->type->requiresBranch());
    }

    public function test_strict_allowlist_rejects_identifiers_extra_payload_and_invalid_dimensions(): void
    {
        $at=new DateTimeImmutable('2026-12-08T12:00:00Z');
        foreach ([
            [EventType::PlayerProfiled,['name'=>'private']],
            [EventType::RankedRunVerified,['game'=>'dino-run','score'=>123]],
            [EventType::RankedRunStarted,['game'=>null]],
            [EventType::RankedRunStarted,['game'=>'unknown']],
            [EventType::CouponIssued,['currency'=>'IRR','amount_minor'=>'1000']],
            [EventType::CouponRedeemed,['currency'=>'IRR','amount_minor'=>0]],
            [EventType::CompetitionSealed,['game'=>'dino-run','winners'=>101]],
        ] as [$type,$payload]) {
            try {new EventV1($type,$at,$payload);self::fail('Invalid event accepted');}catch (DomainException $e) {self::assertNotSame('',$e->getMessage());}
        }
    }
}
