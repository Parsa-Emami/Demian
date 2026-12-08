<?php
declare(strict_types=1);
namespace Domain\Tenancy\Analytics;

enum EventType: string
{
    case PlayerProfiled='player.profiled';
    case RankedRunStarted='ranked.run.started';
    case RankedRunVerified='ranked.run.verified';
    case PracticeRunStarted='practice.run.started';
    case PracticeRunVerified='practice.run.verified';
    case CompetitionCreated='competition.created';
    case CompetitionSealed='competition.sealed';
    case CouponIssued='coupon.issued';
    case CouponRedeemed='coupon.redeemed';

    public function dimensions(): array
    {
        return match($this) {
            self::PlayerProfiled=>[],
            self::RankedRunStarted,self::RankedRunVerified,self::PracticeRunStarted,self::PracticeRunVerified,self::CompetitionCreated=>['game'],
            self::CompetitionSealed=>['game','winners'],
            self::CouponIssued,self::CouponRedeemed=>['currency','amount_minor'],
        };
    }

    public function requiresSubject(): bool
    {
        return !in_array($this,[self::CompetitionCreated,self::CompetitionSealed],true);
    }

    public function requiresBranch(): bool
    {
        return in_array($this,[self::CompetitionSealed,self::CouponIssued,self::CouponRedeemed],true);
    }
}
