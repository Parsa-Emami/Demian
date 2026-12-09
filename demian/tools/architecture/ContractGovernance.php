<?php

namespace Demian\Architecture;

use ReflectionClass;

final class ContractGovernance
{
    public static function validate(array $registry, array $baseline, bool $reflect = true): array
    {
        $errors = [];
        $contracts = $registry['contracts'] ?? [];
        if (($registry['schemaVersion'] ?? null) !== 1 || !$contracts) $errors[] = 'Invalid contract registry';
        foreach ($contracts as $id => $entry) {
            if (!preg_match('/^[a-z][a-z0-9-]*(?:\.[a-z][a-z0-9-]*)+\.v[1-9][0-9]*$/D', $id)
                || !in_array($entry['kind'] ?? null, ['query','command','dto','result','event'], true)
                || !in_array($entry['status'] ?? null, ['active','defined'], true)
                || !is_string($entry['owner'] ?? null) || $entry['owner'] === ''
                || !is_string($entry['class'] ?? null) || !is_array($entry['fields'] ?? null) || !$entry['fields']) {
                $errors[] = 'Invalid contract: '.$id;
                continue;
            }
            foreach ($entry['fields'] as $name => $field) {
                if (!preg_match('/^[A-Za-z][A-Za-z0-9_]*$/D', $name)
                    || !in_array($field['type'] ?? null, ['string','integer','boolean','datetime|null','object','object|null','string|null','list<string>','list<object>'], true)
                    || !is_bool($field['required'] ?? null)) $errors[] = 'Invalid field: '.$id.'.'.$name;
            }
            if ($reflect) {
                if (!class_exists($entry['class'])) {
                    $errors[] = 'Missing contract class: '.$id;
                    continue;
                }
                $class = new ReflectionClass($entry['class']);
                if (!$class->isFinal() || !$class->isReadOnly()) $errors[] = 'Contract class must be final readonly: '.$id;
                $interface = match ($entry['kind']) {
                    'query' => \App\Application\Contracts\Query::class,
                    'command' => \App\Application\Contracts\Command::class,
                    'event' => \Domain\Shared\DomainEvent::class,
                    default => null,
                };
                if ($interface !== null && (!$class->implementsInterface($interface) || $entry['class']::contractId() !== $id)) $errors[] = 'Contract identity mismatch: '.$id;
            }
        }
        foreach (($baseline['contracts'] ?? []) as $id => $entry) {
            if (!isset($contracts[$id]) || $contracts[$id] !== $entry) $errors[] = 'Published version removed or changed: '.$id;
        }
        $codes = $registry['errorCodes'] ?? [];
        if (!is_array($codes) || count($codes) !== count(array_unique($codes))) $errors[] = 'Invalid error vocabulary';
        foreach (($baseline['errorCodes'] ?? []) as $code) if (!in_array($code, $codes, true)) $errors[] = 'Removed error code: '.$code;
        if ($reflect && $codes !== array_map(static fn ($code) => $code->value, \App\Application\Contracts\ErrorCode::cases())) $errors[] = 'Error enum/registry mismatch';
        sort($errors);
        return $errors;
    }

    public static function validateAdr(array $registry, array $previous = []): array
    {
        $errors = [];
        $seen = [];
        $decisions = $registry['decisions'] ?? [];
        if (($registry['schemaVersion'] ?? null) !== 1 || !$decisions) $errors[] = 'Invalid ADR registry';
        foreach ($decisions as $index => $entry) {
            $id = $entry['id'] ?? '';
            if ($id !== 'ADR-'.str_pad((string)($index + 1),3,'0',STR_PAD_LEFT)) $errors[] = 'Non-contiguous ADR: '.$id;
            foreach (['title','decision','consequence'] as $key) if (!is_string($entry[$key] ?? null) || trim($entry[$key]) === '') $errors[] = 'Missing ADR '.$key.': '.$id;
            if (!preg_match('/^DEA-(0[1-9]|[1-6][0-9]|70)$/D', $entry['phase'] ?? '') || ($entry['status'] ?? null) !== 'proposed') $errors[] = 'Invalid ADR phase/status: '.$id;
            if (!is_array($entry['supersedes'] ?? null)) {
                $errors[] = 'Invalid supersedes: '.$id;
            } else {
                foreach ($entry['supersedes'] as $target) if (!isset($seen[$target])) $errors[] = 'Unknown or forward ADR supersession: '.$id;
            }
            $seen[$id] = $entry;
        }
        foreach (($previous['decisions'] ?? []) as $entry) if (($seen[$entry['id']] ?? null) !== $entry) $errors[] = 'Prior ADR rewritten or removed: '.$entry['id'];
        sort($errors);
        return $errors;
    }
}
