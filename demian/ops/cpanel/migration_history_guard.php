<?php
declare(strict_types=1);

/**
 * Read-only release-pair migration integrity guard. No database connection,
 * migration execution, secrets, or claim of schema compatibility.
 */
function migrationInventory(string $release): array
{
    $root = realpath($release);
    if ($root === false || $root !== $release || !is_dir($root) || is_link($release)) {
        throw new RuntimeException('Invalid canonical release directory.');
    }
    $dir = $root.'/database/migrations';
    if (!is_dir($dir) || is_link($dir) || realpath($dir) !== $dir) {
        throw new RuntimeException('Missing or linked migration directory.');
    }
    $result = [];
    foreach (new FilesystemIterator($dir, FilesystemIterator::SKIP_DOTS) as $entry) {
        $name = $entry->getFilename();
        if ($name === '.gitkeep' && $entry->isFile() && !$entry->isLink()) continue;
        if ($entry->isLink() || !$entry->isFile() ||
            !preg_match('/^\d{4}_\d{2}_\d{2}_\d{6}_[a-zA-Z0-9_]+\.php$/D', $name)) {
            throw new RuntimeException('Unexpected migration inventory entry.');
        }
        $digest = hash_file('sha256', $entry->getPathname());
        if (!is_string($digest)) throw new RuntimeException('Unreadable migration.');
        $result[$name] = $digest;
    }
    if ($result === []) throw new RuntimeException('Empty migration inventory.');
    ksort($result, SORT_STRING);
    return $result;
}

function migrationPair(string $mode, array $previous, array $candidate): array
{
    if (!in_array($mode, ['deploy','rollback'], true) || !$previous || !$candidate) {
        throw new RuntimeException('Invalid migration comparison.');
    }
    foreach (array_intersect_key($previous, $candidate) as $name => $digest) {
        if (!hash_equals($digest, $candidate[$name])) {
            throw new RuntimeException('Historical migration modified: '.$name);
        }
    }
    $removed = array_keys(array_diff_key($previous, $candidate));
    $added = array_keys(array_diff_key($candidate, $previous));
    if ($mode === 'deploy' && $removed) {
        throw new RuntimeException('Deploy would remove historical migrations.');
    }
    if ($mode === 'rollback' && $removed && $added) {
        throw new RuntimeException('Incomparable migration histories; forward repair review required.');
    }
    // A code-only rollback must never run down() or migrate. Additions in either
    // direction require separate evidence of old/new application compatibility.
    return ['schema'=>1,'mode'=>$mode,'previous_count'=>count($previous),
        'candidate_count'=>count($candidate),'added'=>$added,'removed'=>$removed,
        'history_compatible'=>true,'database_schema_verified'=>false,'production_authorized'=>false];
}

if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) {
    try {
        if ($argc !== 4) throw new RuntimeException('Expected mode and two canonical release directories.');
        $report = migrationPair($argv[1], migrationInventory($argv[2]), migrationInventory($argv[3]));
        echo json_encode($report, JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES).PHP_EOL;
    } catch (Throwable $e) {
        fwrite(STDERR, 'Migration history rejected: '.$e->getMessage().PHP_EOL);
        exit(1);
    }
}
