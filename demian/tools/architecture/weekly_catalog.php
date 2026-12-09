<?php

$root = dirname(__DIR__, 2);
$source = $root.'/resources/game/weekly-content.json';
$target = $root.'/src/Domain/Arcade/WeeklyContentCatalog.php';
$raw = file_get_contents($source);
if ($raw === false) {
    throw new RuntimeException('Weekly content source is unreadable.');
}
$json = rtrim($raw, "\r\n");
$data = json_decode($json, true, flags: JSON_THROW_ON_ERROR);
if (!is_array($data) || preg_match('/^DEMIAN_WEEKLY_CATALOG(?:;)?\r?$/m', $json)) {
    throw new RuntimeException('Invalid weekly catalog.');
}
$expected = "<?php\n\nnamespace Domain\\Arcade;\n\nfinal class WeeklyContentCatalog\n{\n    public const JSON = <<<'DEMIAN_WEEKLY_CATALOG'\n".$json."\nDEMIAN_WEEKLY_CATALOG;\n}\n";
if (($argv[1] ?? '') === '--check') {
    if (!is_file($target) || file_get_contents($target) !== $expected) {
        fwrite(STDERR, "Weekly content catalog drift. Regenerate with php tools/architecture/weekly_catalog.php --write\n");
        exit(1);
    }
    echo "Weekly content catalog matches canonical JSON.\n";
    exit(0);
}
if (($argv[1] ?? '') !== '--write') {
    fwrite(STDERR, "Usage: php tools/architecture/weekly_catalog.php --check|--write\n");
    exit(2);
}
if (file_put_contents($target, $expected, LOCK_EX) !== strlen($expected)) {
    throw new RuntimeException('Cannot generate weekly catalog.');
}
echo "Generated weekly content catalog.\n";
