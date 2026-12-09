<?php

require __DIR__.'/ContextInventory.php';
require __DIR__.'/DependencyCycleGate.php';

use Demian\Architecture\ContextInventory;
use Demian\Architecture\DependencyCycleGate;

$root=dirname(__DIR__,2);
$registry=json_decode(file_get_contents($root.'/docs/enterprise-architecture/table-ownership.json'),true,flags:JSON_THROW_ON_ERROR);
$current=DependencyCycleGate::graph(ContextInventory::inspect(ContextInventory::collect($root),$registry));
$previous=[];
$sha=$argv[1]??null;
if ($sha!==null) {
    if (!preg_match('/^[a-f0-9]{40}$/D',$sha)) throw new InvalidArgumentException('Invalid baseline SHA');
    $git=static function(array $args) use ($root): string {
        $process=proc_open(array_merge(['git','-C',$root],$args),[1=>['pipe','w'],2=>['pipe','w']],$pipes);
        if (!is_resource($process)) throw new RuntimeException('Cannot start git');
        $out=stream_get_contents($pipes[1]); $err=stream_get_contents($pipes[2]);
        fclose($pipes[1]);fclose($pipes[2]);
        if (proc_close($process)!==0) throw new RuntimeException('Git baseline read failed: '.$err);
        return $out;
    };
    $sources=[];
    $tree=$git(['ls-tree','--full-tree','-r','--name-only','-z',$sha,'--','demian/app','demian/src/Domain','demian/routes','demian/database/migrations','demian/database/seeders','demian/database/factories','demian/config','demian/bootstrap']);
    foreach (explode("\0",$tree) as $path) if (str_ends_with($path,'.php')) $sources[substr($path,7)]=$git(['show',$sha.':'.$path]);
    if (!$sources) throw new RuntimeException('Empty baseline source inventory');
    $previous=DependencyCycleGate::graph(ContextInventory::inspect($sources,$registry));
}
$cycles=DependencyCycleGate::cyclicEdges($current);
$added=$sha===null?[]:DependencyCycleGate::added($current,$previous);
echo json_encode(['baseline'=>$sha,'cyclicEdges'=>$cycles,'newCyclicEdges'=>$added,'mode'=>$sha===null?'inventory-only':'enforced'],JSON_PRETTY_PRINT|JSON_UNESCAPED_SLASHES|JSON_THROW_ON_ERROR).PHP_EOL;
exit($added===[]?0:1);
