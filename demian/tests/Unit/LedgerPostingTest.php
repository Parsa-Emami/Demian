<?php
declare(strict_types=1);
namespace Tests\Unit;

use Domain\Tenancy\Subscription\LedgerPosting;
use DomainException;
use PHPUnit\Framework\TestCase;

final class LedgerPostingTest extends TestCase
{
    public function test_integer_rounding_and_bounds(): void
    {
        self::assertSame(2,LedgerPosting::rate(1,3,2));
        self::assertSame(3,LedgerPosting::rate(2,3,2));
        self::assertSame(5,LedgerPosting::rate(3,3,2));
        self::assertSame(1,LedgerPosting::rate(1,1,2));
        self::assertSame(1000000000000,LedgerPosting::rate(1000,1000000000,1));
        foreach ([[0,1,1],[1001,1,1],[1,0,1],[1,1,0],[1,1,3],[1,1000000001,1]] as $args) {
            try {LedgerPosting::rate(...$args);self::fail('Invalid rate accepted.');} catch (DomainException) {}
        }
    }
    public function test_equal_opposite_lines(): void
    {
        foreach (['EUR','JPY','USD'] as $currency) {
            $p=new LedgerPosting($currency,123);
            $r=new LedgerPosting($currency,123,true);
            self::assertSame(123,$p->lines()[0]['amount_minor']);
            self::assertSame(123,$p->lines()[1]['amount_minor']);
            self::assertSame('debit',$p->lines()[0]['side']);
            self::assertSame('credit',$p->lines()[1]['side']);
            self::assertSame('credit',$r->lines()[0]['side']);
            self::assertSame('debit',$r->lines()[1]['side']);
            self::assertSame($currency,$r->lines()[0]['currency']);
        }
        $this->expectException(DomainException::class);
        new LedgerPosting('ZZZ',1);
    }
}
