<?php

namespace Tests\Unit;

use Demian\Architecture\DependencyCycleGate;
use PHPUnit\Framework\TestCase;

require_once dirname(__DIR__,2).'/tools/architecture/DependencyCycleGate.php';

final class EnterpriseDependencyCycleTest extends TestCase
{
    public function test_existing_cycle_is_inventory_but_added_cycle_fails(): void
    {
        $base=['a'=>['b'],'b'=>['a'],'c'=>[]];
        self::assertSame(['a -> b','b -> a'],DependencyCycleGate::cyclicEdges($base));
        self::assertSame([],DependencyCycleGate::added($base,$base));
        $candidate=['a'=>['b'],'b'=>['a','c'],'c'=>['a']];
        self::assertSame(['b -> c','c -> a'],DependencyCycleGate::added($candidate,$base));
    }

    public function test_acyclic_graph_and_self_reference(): void
    {
        self::assertSame([],DependencyCycleGate::cyclicEdges(['a'=>['b'],'b'=>['c'],'c'=>[]]));
        self::assertSame(['a -> a'],DependencyCycleGate::cyclicEdges(['a'=>['a']]));
    }

    public function test_cycle_removal_is_allowed(): void
    {
        self::assertSame([],DependencyCycleGate::added(['a'=>['b'],'b'=>[]],['a'=>['b'],'b'=>['a']]));
    }
}
