<?php

namespace Tests\Unit;

use Demian\Architecture\BoundaryInspector;
use PHPUnit\Framework\TestCase;

require_once dirname(__DIR__, 2).'/tools/architecture/BoundaryInspector.php';

final class EnterpriseBoundaryTest extends TestCase
{
    public function test_repository_protected_modules_have_no_unapproved_dependencies(): void
    {
        $report = BoundaryInspector::inspectDirectory(dirname(__DIR__, 2));
        self::assertGreaterThanOrEqual(35, $report['files']);
        self::assertSame([], $report['violations'], implode(PHP_EOL, $report['violations']));
        self::assertContains('domain:shared', $report['edges']['domain:economy']);
        self::assertContains('domain:arcade', $report['edges']['application:analytics']);
    }

    public function test_framework_import_fully_qualified_reference_helper_and_group_are_rejected(): void
    {
        $fixtures = [
            'use Illuminate\Support\Facades\DB; class Example {}',
            'class Example { public function run() { return \Illuminate\Support\Facades\DB::table("x"); } }',
            'class Example { public function run() { return config("secret"); } }',
            'use Illuminate\Support\Facades\{DB, Cache}; class Example {}',
            'use Carbon\CarbonImmutable as Date; class Example {}',
            'class Example { public function run() { return file_get_contents("x"); } }',
        ];
        foreach ($fixtures as $fixture) {
            $result = BoundaryInspector::inspect(['src/Domain/Arcade/Example.php' => '<?php namespace Domain\Arcade; '.$fixture]);
            self::assertNotEmpty($result['violations'], $fixture);
        }
    }

    public function test_approved_domain_port_and_comments_are_not_rejected(): void
    {
        $source = '<?php namespace Domain\Economy; use Domain\Shared\Clock; /* Illuminate\Support\Facades\DB */ class Example { public function __construct(private Clock $clock) {} public function read() { return $this->clock->now(); } }';
        $report = BoundaryInspector::inspect(['src/Domain/Economy/Example.php' => $source]);
        self::assertSame([], $report['violations']);
        self::assertSame(['domain:shared'], $report['edges']['domain:economy']);
    }

    public function test_application_cannot_reference_concrete_adapter_or_unapproved_domain(): void
    {
        foreach (['App\Infrastructure\Analytics\DatabaseRetentionReader', 'Domain\Economy\Entities\Coupon'] as $dependency) {
            $report = BoundaryInspector::inspect(['app/Application/Analytics/Example.php' => '<?php namespace App\Application\Analytics; use '.$dependency.'; class Example {}']);
            self::assertNotEmpty($report['violations']);
        }
    }

    public function test_cycles_are_reported_and_namespace_mismatch_fails(): void
    {
        $report = BoundaryInspector::inspect([
            'src/Domain/Arcade/A.php' => '<?php namespace Domain\Arcade; use Domain\Economy\B; class A {}',
            'src/Domain/Economy/B.php' => '<?php namespace Domain\Economy; use Domain\Arcade\A; class B {}',
        ]);
        self::assertNotEmpty(array_filter($report['violations'], static fn ($v) => str_starts_with($v, 'Module cycle:')));
        self::assertNotEmpty(BoundaryInspector::inspect(['src/Domain/Arcade/X.php' => '<?php namespace Domain\Shared; class X {}'])['violations']);
        self::assertSame([], BoundaryInspector::cycles(['a' => ['b'], 'b' => ['c'], 'c' => []]));
    }
}
