<?php

namespace Demian\Architecture;

use RecursiveDirectoryIterator;
use RecursiveIteratorIterator;
use RuntimeException;
use SplFileInfo;

final class BoundaryInspector
{
    private const DOMAIN_MODULES = ['arcade', 'economy', 'gameengine', 'shared', 'usermanagement'];
    private const APPLICATION_MODULES = ['analytics'];
    private const APPLICATION_DOMAIN_PORTS = ['analytics' => ['arcade', 'shared']];
    private const LEGACY_READ = 'src/Domain/Arcade/WeeklyContent.php';
    private const LEGACY_BLOB = '04ccfe533fae1add8300c8d3d72b78a122adfbbe';
    private const FORBIDDEN_CALLS = ['app', 'resolve', 'config', 'env', 'request', 'response', 'auth', 'session', 'cache', 'logger', 'dispatch', 'event', 'now', 'today', 'storage_path', 'base_path', 'public_path', 'database_path', 'file_get_contents', 'file_put_contents', 'fopen', 'curl_init', 'fsockopen', 'shell_exec', 'exec', 'system', 'passthru', 'getenv'];
    private const FORBIDDEN_SHORT = ['db', 'cache', 'log', 'http', 'redis', 'storage', 'config', 'auth', 'app', 'route', 'carbon', 'carbonimmutable', 'illuminate', 'symfony', 'pdo', 'mysqli', 'eloquent'];

    public static function inspectDirectory(string $projectRoot): array
    {
        $sources = [];
        foreach (['src/Domain', 'app/Application'] as $relative) {
            $directory = $projectRoot.'/'.$relative;
            if (!is_dir($directory)) {
                throw new RuntimeException('Missing protected directory: '.$relative);
            }
            $iterator = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($directory, RecursiveDirectoryIterator::SKIP_DOTS));
            foreach ($iterator as $file) {
                if ($file instanceof SplFileInfo && $file->isFile() && $file->getExtension() === 'php') {
                    if ($file->isLink()) {
                        throw new RuntimeException('Symlink in protected source: '.$file->getPathname());
                    }
                    $path = str_replace('\\', '/', substr($file->getPathname(), strlen($projectRoot) + 1));
                    $contents = file_get_contents($file->getPathname());
                    if ($contents === false) {
                        throw new RuntimeException('Cannot read '.$path);
                    }
                    $sources[$path] = $contents;
                }
            }
        }
        return self::inspect($sources);
    }

    public static function inspect(array $sources): array
    {
        ksort($sources);
        $violations = [];
        $edges = [];
        $exceptions = [];
        foreach ($sources as $path => $source) {
            $prefix = str_starts_with($path, 'src/Domain/') ? 'src/Domain/' : (str_starts_with($path, 'app/Application/') ? 'app/Application/' : null);
            if ($prefix === null) {
                $violations[] = $path.': outside protected roots';
                continue;
            }
            $domain = $prefix === 'src/Domain/';
            $parts = explode('/', substr($path, strlen($prefix)));
            $module = strtolower($parts[0]);
            $from = ($domain ? 'domain:' : 'application:').$module;
            $edges[$from] ??= [];
            if (count($parts) < 2 || !in_array($module, $domain ? self::DOMAIN_MODULES : self::APPLICATION_MODULES, true)) {
                $violations[] = $path.': unregistered module';
            }
            $expected = ($domain ? 'Domain' : 'App\\Application').'\\'.implode('\\', array_slice($parts, 0, -1));
            $tokens = array_values(array_filter(token_get_all($source, TOKEN_PARSE), static fn ($t) => !is_array($t) || !in_array($t[0], [T_WHITESPACE,T_COMMENT,T_DOC_COMMENT], true)));
            $namespaceCount = 0;
            $legacy = $path === self::LEGACY_READ && sha1('blob '.strlen($source)."\0".$source) === self::LEGACY_BLOB;
            foreach ($tokens as $i => $token) {
                if (!is_array($token)) continue;
                [$kind, $value, $line] = $token;
                $previous = $tokens[$i-1] ?? null;
                $next = $tokens[$i+1] ?? null;
                $prevKind = is_array($previous) ? $previous[0] : null;
                $location = $path.':'.$line;
                if ($kind === T_NAMESPACE) {
                    $namespaceCount++;
                    if (!is_array($next) || $next[1] !== $expected) $violations[] = $location.': namespace/path mismatch';
                    continue;
                }
                if ($prevKind === T_NAMESPACE) continue;
                if ($kind === T_NS_SEPARATOR && $next === '{') {
                    $violations[] = $location.': grouped imports are not allowed in protected modules';
                }
                if (in_array($kind, [T_INCLUDE,T_INCLUDE_ONCE,T_REQUIRE,T_REQUIRE_ONCE,T_EVAL,T_EXIT], true)) {
                    $violations[] = $location.': forbidden execution or file inclusion';
                }
                if (!in_array($kind, [T_STRING,T_NAME_QUALIFIED,T_NAME_FULLY_QUALIFIED,T_NAME_RELATIVE], true)) continue;
                $name = strtolower(ltrim($value, '\\'));
                $segments = explode('\\', $name);
                if ($kind === T_NAME_RELATIVE) continue;
                if (count($segments) > 1) {
                    $target = null;
                    if ($segments[0] === 'domain' && in_array($segments[1], self::DOMAIN_MODULES, true)) {
                        $target = 'domain:'.$segments[1];
                        $allowed = $domain ? ($segments[1] === $module || $segments[1] === 'shared') : in_array($segments[1], self::APPLICATION_DOMAIN_PORTS[$module] ?? [], true);
                    } elseif (count($segments) >= 3 && $segments[0] === 'app' && $segments[1] === 'application' && in_array($segments[2], self::APPLICATION_MODULES, true)) {
                        $target = 'application:'.$segments[2];
                        $allowed = !$domain && $segments[2] === $module;
                    } else {
                        $allowed = false;
                    }
                    if ($target !== null && $target !== $from) $edges[$from][] = $target;
                    if (!$allowed) $violations[] = $location.': forbidden dependency '.$value;
                    continue;
                }
                if (in_array($name, self::FORBIDDEN_SHORT, true) && ($prevKind === T_USE || $next === '::' || (is_array($next) && $next[0] === T_DOUBLE_COLON) || $prevKind === T_NEW)) {
                    $violations[] = $location.': forbidden framework/infrastructure reference '.$value;
                }
                if ($next === '(' && in_array($name, self::FORBIDDEN_CALLS, true) && !in_array($prevKind, [T_FUNCTION,T_OBJECT_OPERATOR,T_NULLSAFE_OBJECT_OPERATOR,T_DOUBLE_COLON], true)) {
                    if ($legacy && $name === 'file_get_contents') {
                        $exceptions[] = $location.': pinned legacy weekly content read; remove in DEA-03/04';
                    } else {
                        $violations[] = $location.': forbidden infrastructure call '.$value;
                    }
                }
            }
            if ($namespaceCount !== 1) $violations[] = $path.': exactly one namespace is required';
        }
        foreach ($edges as &$targets) {
            $targets = array_values(array_unique($targets));
            sort($targets);
        }
        unset($targets);
        foreach (self::cycles($edges) as $cycle) $violations[] = 'Module cycle: '.$cycle;
        sort($violations);
        sort($exceptions);
        return ['files' => count($sources), 'edges' => $edges, 'violations' => array_values(array_unique($violations)), 'exceptions' => $exceptions];
    }

    public static function cycles(array $edges): array
    {
        $state = [];
        $stack = [];
        $cycles = [];
        $visit = function (string $node) use (&$visit, &$state, &$stack, &$cycles, $edges): void {
            if (($state[$node] ?? 0) === 2) return;
            if (($state[$node] ?? 0) === 1) {
                $start = array_search($node, $stack, true);
                $cycles[] = implode(' -> ', array_merge(array_slice($stack, $start), [$node]));
                return;
            }
            $state[$node] = 1;
            $stack[] = $node;
            foreach ($edges[$node] ?? [] as $target) $visit($target);
            array_pop($stack);
            $state[$node] = 2;
        };
        foreach (array_keys($edges) as $node) $visit($node);
        return array_values(array_unique($cycles));
    }
}
