<?php

require __DIR__.'/BoundaryInspector.php';

$result = \Demian\Architecture\BoundaryInspector::inspectDirectory(dirname(__DIR__, 2));
echo json_encode($result, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR).PHP_EOL;
exit($result['violations'] === [] ? 0 : 1);
