<?php

namespace Demian\Architecture;

final class DependencyCycleGate
{
    public static function cyclicEdges(array $graph): array
    {
        $index=0; $indices=[]; $low=[]; $stack=[]; $active=[]; $components=[]; $component=0;
        $visit=function(string $node) use (&$visit,&$index,&$indices,&$low,&$stack,&$active,&$components,&$component,$graph): void {
            $indices[$node]=$low[$node]=$index++;
            $stack[]=$node; $active[$node]=true;
            foreach ($graph[$node]??[] as $next) {
                if (!array_key_exists($next,$indices)) {
                    $visit($next);
                    $low[$node]=min($low[$node],$low[$next]);
                } elseif (isset($active[$next])) $low[$node]=min($low[$node],$indices[$next]);
            }
            if ($low[$node]!==$indices[$node]) return;
            do {
                $current=array_pop($stack);
                unset($active[$current]);
                $components[$current]=$component;
            } while ($current!==$node);
            $component++;
        };
        foreach (array_keys($graph) as $node) if (!array_key_exists($node,$indices)) $visit($node);
        $edges=[];
        foreach ($graph as $from=>$targets) foreach ($targets as $to) if ($components[$from]===$components[$to]) $edges[]=$from.' -> '.$to;
        $edges=array_values(array_unique($edges));sort($edges);
        return $edges;
    }

    public static function graph(array $inventory): array
    {
        return array_map(static fn(array $row): array=>$row['dependencies'],$inventory['source_dependencies']);
    }

    public static function added(array $current,array $previous): array
    {
        return array_values(array_diff(self::cyclicEdges($current),self::cyclicEdges($previous)));
    }
}
