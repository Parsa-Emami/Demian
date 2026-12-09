<?php

namespace Tests\Unit;

use Demian\Architecture\ContextInventory;
use PHPUnit\Framework\TestCase;

require_once dirname(__DIR__,2).'/tools/architecture/ContextInventory.php';

final class EnterpriseContextInventoryTest extends TestCase
{
    public function test_repository_migrations_and_models_have_explicit_owners(): void
    {
        $root=dirname(__DIR__,2);
        $registry=json_decode(file_get_contents($root.'/docs/enterprise-architecture/table-ownership.json'),true,flags:JSON_THROW_ON_ERROR);
        $result=ContextInventory::inspect(ContextInventory::collect($root),$registry);
        self::assertSame([],$result['violations'],implode(PHP_EOL,$result['violations']));
        self::assertCount(count($registry['tables'])-1,$result['migration_tables']);
        self::assertGreaterThan(100,$result['files']);
        self::assertArrayHasKey('arcade_players',$result['table_access_candidates']);
        self::assertArrayHasKey('app/Infrastructure/DatabaseTransaction.php',$result['transaction_sites']);
        self::assertContains('app/Application/Analytics/RetentionSnapshot.php',$result['source_dependencies']['app/Services/Arcade/RetentionReport.php']['dependencies']);
    }

    public function test_unknown_and_dynamic_migration_tables_are_rejected(): void
    {
        $sources=['database/migrations/example.php'=>'<?php Schema::create("unowned", function () {}); Schema::create($name, function () {});'];
        $result=ContextInventory::inspect($sources,['tables'=>[],'models'=>[]]);
        self::assertCount(2,$result['violations']);
    }

    public function test_aliases_candidates_transactions_and_comments(): void
    {
        $sources=[
            'database/migrations/example.php'=>'<?php Schema::create("arcade_demo", function () {});',
            'app/Services/Example.php'=>'<?php namespace App\Services; use Domain\Arcade\Demo as Policy; class Example { function run() { /* DB::table("bad"); */ DB::transaction(function () { DB::table("arcade_demo as d")->update([]); }); return new Policy(); } }',
            'src/Domain/Arcade/Demo.php'=>'<?php namespace Domain\Arcade; class Demo {}',
        ];
        $registry=['tables'=>['arcade_demo'=>['owner'=>'demo','source'=>'migration']],'models'=>[]];
        $result=ContextInventory::inspect($sources,$registry);
        self::assertSame([],$result['violations']);
        self::assertContains('src/Domain/Arcade/Demo.php',$result['source_dependencies']['app/Services/Example.php']['dependencies']);
        self::assertNotEmpty($result['table_access_candidates']['arcade_demo']['app/Services/Example.php']['write_signals']);
        self::assertSame('transaction',$result['transaction_sites']['app/Services/Example.php'][0]['operation']);
    }

    public function test_orphan_registry_and_unknown_literal_query_fail(): void
    {
        $result=ContextInventory::inspect(['app/Services/X.php'=>'<?php namespace App\Services; class X { function run() { DB::table("not_owned")->get(); } }'],['tables'=>['missing'=>['owner'=>'x','source'=>'migration']],'models'=>[]]);
        self::assertCount(2,$result['violations']);
    }

    public function test_method_and_enum_case_names_do_not_create_false_class_edges(): void
    {
        $sources=[
            'src/Domain/Tenancy/Tenant.php'=>'<?php namespace Domain\Tenancy; class Tenant { function scope(Scope $scope): Scope { return $scope; } }',
            'src/Domain/Tenancy/Scope.php'=>'<?php namespace Domain\Tenancy; class Scope { static function tenant(): Scope { return new Scope(); } function kind(): ScopeKind { return ScopeKind::Tenant; } }',
            'src/Domain/Tenancy/ScopeKind.php'=>'<?php namespace Domain\Tenancy; enum ScopeKind { case Tenant; }',
        ];
        $report=ContextInventory::inspect($sources,['tables'=>[],'models'=>[]]);
        self::assertSame(['src/Domain/Tenancy/Scope.php'],$report['source_dependencies']['src/Domain/Tenancy/Tenant.php']['dependencies']);
        self::assertSame(['src/Domain/Tenancy/ScopeKind.php'],$report['source_dependencies']['src/Domain/Tenancy/Scope.php']['dependencies']);
        self::assertSame([],$report['source_dependencies']['src/Domain/Tenancy/ScopeKind.php']['dependencies']);
    }
}
