<?php

namespace Tests\Unit;

use Domain\Arcade\WeeklyContent;
use Domain\Arcade\WeeklyContentCatalog;
use PHPUnit\Framework\TestCase;

final class WeeklyContentCatalogContractTest extends TestCase
{
    public function test_compiled_catalog_is_byte_aligned_with_canonical_json(): void
    {
        $source=file_get_contents(dirname(__DIR__,2).'/resources/game/weekly-content.json');
        self::assertSame(rtrim($source,"\r\n"),WeeklyContentCatalog::JSON);
        $decoded=json_decode($source,true,flags:JSON_THROW_ON_ERROR);
        self::assertSame($decoded,json_decode(WeeklyContentCatalog::JSON,true,flags:JSON_THROW_ON_ERROR));
        foreach ($decoded['versions'] as $game=>$version) self::assertSame($version,WeeklyContent::version($game));
        self::assertSame($decoded['coffeeScoreAttack'],WeeklyContent::coffeeScoreRules());
    }
}
