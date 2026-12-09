<?php
declare(strict_types=1);
namespace Tests\Unit;

use Domain\Tenancy\Subscription\InvoiceTotals;
use DomainException;
use PHPUnit\Framework\TestCase;

final class InvoiceTotalsTest extends TestCase
{
    public function test_half_up_per_line_and_maximum_totals(): void
    {
        $s=(new InvoiceTotals('EUR',2000,[5,3,2]))->snapshot();
        self::assertSame(10,$s['net_minor']);
        self::assertSame(2,$s['tax_minor']);
        self::assertSame(12,$s['total_minor']);
        self::assertSame([1,1,0],array_column($s['lines'],'tax_minor'));
        self::assertSame(1,(new InvoiceTotals('JPY',5000,[1]))->snapshot()['tax_minor']);
        self::assertSame(200000000000000,(new InvoiceTotals('USD',10000,array_fill(0,100,1000000000000)))->snapshot()['total_minor']);
    }
    public function test_invalid_terms_fail_closed(): void
    {
        foreach ([['ZZZ',0,[1]],['EUR',-1,[1]],['EUR',10001,[1]],['EUR',0,[]],['EUR',0,[0]],['EUR',0,[1.5]],['EUR',0,[1000000000001]],['EUR',0,array_fill(0,101,1)]] as $args) {
            try {new InvoiceTotals(...$args);self::fail('Invalid invoice accepted.');} catch (DomainException $e) {self::assertContains($e->getMessage(),['Invalid commercial plan terms.','Invalid invoice terms.','Invalid invoice amount.']);}
        }
    }
}
