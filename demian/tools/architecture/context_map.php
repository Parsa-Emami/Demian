<?php

require __DIR__.'/ContextInventory.php';

$root=dirname(__DIR__,2);
$registry=json_decode(file_get_contents($root.'/docs/enterprise-architecture/table-ownership.json'),true,flags:JSON_THROW_ON_ERROR);
$result=\Demian\Architecture\ContextInventory::inspect(\Demian\Architecture\ContextInventory::collect($root),$registry);
echo json_encode($result,JSON_PRETTY_PRINT|JSON_UNESCAPED_SLASHES|JSON_THROW_ON_ERROR).PHP_EOL;
exit($result['violations']===[]?0:1);
