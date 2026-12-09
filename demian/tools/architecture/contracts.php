<?php

require dirname(__DIR__,2).'/vendor/autoload.php';
require __DIR__.'/ContractGovernance.php';

use Demian\Architecture\ContractGovernance;

$root=dirname(__DIR__,2);
$read=static fn(string $path): array => json_decode(file_get_contents($path),true,flags:JSON_THROW_ON_ERROR);
$docs=$root.'/docs/enterprise-architecture';
$current=$read($docs.'/contracts/registry.json');
$baseline=$read($docs.'/contracts/v1-baseline.json');
$adrs=$read($docs.'/adr/registry.json');
$errors=ContractGovernance::validate($current,$baseline);
$errors=array_merge($errors,ContractGovernance::validateAdr($adrs));
if ($argc === 4) {
    $prior=$read($argv[1]);
    $priorBaseline=$read($argv[2]);
    $priorAdrs=$read($argv[3]);
    $errors=array_merge($errors,ContractGovernance::validate($current,$prior,false),ContractGovernance::validateAdr($adrs,$priorAdrs));
    if ($priorBaseline !== $baseline) $errors[]='Immutable v1 baseline changed';
} elseif ($argc !== 1) {
    throw new InvalidArgumentException('Expected zero or three prior registry paths.');
}
echo json_encode(['contracts'=>count($current['contracts']),'adrs'=>count($adrs['decisions']),'violations'=>array_values(array_unique($errors))],JSON_PRETTY_PRINT|JSON_THROW_ON_ERROR).PHP_EOL;
exit($errors===[]?0:1);
