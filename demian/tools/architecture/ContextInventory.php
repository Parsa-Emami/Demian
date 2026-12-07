<?php

namespace Demian\Architecture;

use RecursiveDirectoryIterator;
use RecursiveIteratorIterator;
use RuntimeException;

final class ContextInventory
{
    private const ROOTS = ['app', 'src/Domain', 'routes', 'database/migrations', 'database/seeders', 'database/factories', 'config', 'bootstrap'];
    private const READ = ['select','selectraw','get','first','find','findorfail','count','exists','pluck','value','sum','avg','min','max','paginate','cursor','chunk','chunkbyid','sole','firstorfail'];
    private const WRITE = ['insert','insertgetid','insertorignore','update','updateorinsert','updateorcreate','upsert','delete','forceDelete','truncate','create','save','forcefill','increment','decrement','destroy','attach','detach','sync','restore'];
    private const TX = ['transaction','begintransaction','commit','rollback','lockforupdate','sharedlock'];
    private const TABLE_METHODS = ['table','from','join','leftjoin','rightjoin','crossjoin','constrained','references','on','create','rename','drop','dropifexists'];

    public static function collect(string $root): array
    {
        $sources = [];
        foreach (self::ROOTS as $relative) {
            if (!is_dir($root.'/'.$relative)) continue;
            $it = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($root.'/'.$relative, RecursiveDirectoryIterator::SKIP_DOTS));
            foreach ($it as $file) {
                if (!$file->isFile() || $file->getExtension() !== 'php') continue;
                if ($file->isLink()) throw new RuntimeException('Symlink: '.$file->getPathname());
                $path = str_replace('\\','/',substr($file->getPathname(),strlen($root)+1));
                $contents = file_get_contents($file->getPathname());
                if ($contents === false) throw new RuntimeException('Unreadable: '.$path);
                $sources[$path] = $contents;
            }
        }
        return $sources;
    }

    private static function tokens(string $source): array
    {
        return array_values(array_filter(token_get_all($source, TOKEN_PARSE), static fn ($t) => !is_array($t) || !in_array($t[0],[T_WHITESPACE,T_COMMENT,T_DOC_COMMENT,T_OPEN_TAG],true)));
    }

    private static function value(mixed $token): string
    {
        return is_array($token) ? $token[1] : (string)$token;
    }

    private static function literal(mixed $token): ?string
    {
        if (!is_array($token) || $token[0] !== T_CONSTANT_ENCAPSED_STRING) return null;
        $value = substr($token[1],1,-1);
        return preg_match('/^[a-z][a-z0-9_]*(?:\s+(?:as\s+)?[a-z][a-z0-9_]*)?$/iD',$value) ? strtolower(explode(' ', preg_replace('/\s+/',' ',$value))[0]) : null;
    }

    public static function inspect(array $sources, array $registry): array
    {
        ksort($sources);
        $owners = $registry['tables'] ?? [];
        $models = $registry['models'] ?? [];
        $classFiles = [];
        $tokenized = [];
        $violations = [];
        $created = [];
        $records = [];
        $tableFiles = [];
        $transactions = [];
        $dynamic = [];
        foreach ($sources as $path=>$source) {
            $tokens = self::tokens($source);
            $tokenized[$path] = $tokens;
            $namespace = '';
            foreach ($tokens as $i=>$token) {
                if (is_array($token) && $token[0]===T_NAMESPACE) {
                    $namespace=self::value($tokens[$i+1]??null);
                    break;
                }
            }
            if (str_starts_with($path,'app/') || str_starts_with($path,'src/Domain/')) {
                $class = $namespace.'\\'.pathinfo($path,PATHINFO_FILENAME);
                $classFiles[strtolower($class)] = $path;
            }
        }
        foreach ($tokenized as $path=>$tokens) {
            $namespace='';
            $aliases=[];
            $references=[];
            $tableRefs=[];
            $reads=[];
            $writes=[];
            $tx=[];
            $unresolved=[];
            foreach ($tokens as $i=>$token) {
                if (!is_array($token)) continue;
                [$kind,$value,$line]=$token;
                $lower=strtolower($value);
                $prev=self::value($tokens[$i-1]??null);
                $next=self::value($tokens[$i+1]??null);
                if ($kind===T_NAMESPACE) {
                    $namespace=self::value($tokens[$i+1]??null);
                    continue;
                }
                if ($kind===T_USE && is_array($tokens[$i+1]??null) && in_array($tokens[$i+1][0],[T_NAME_QUALIFIED,T_NAME_FULLY_QUALIFIED],true)) {
                    $import=ltrim(self::value($tokens[$i+1]),'\\');
                    $parts=explode('\\',$import);
                    $alias=strtolower(end($parts));
                    if (strtolower(self::value($tokens[$i+2]??null))==='as') $alias=strtolower(self::value($tokens[$i+3]??null));
                    $aliases[$alias]=$import;
                    $references[$import]=true;
                }
                if (in_array($kind,[T_NAME_QUALIFIED,T_NAME_FULLY_QUALIFIED],true) && strtolower($prev)!=='namespace') {
                    $name=ltrim($value,'\\');
                    $segments=explode('\\',$name);
                    $first=strtolower($segments[0]);
                    if (isset($aliases[$first])) {
                        array_shift($segments);
                        $name=$aliases[$first].($segments?'\\'.implode('\\',$segments):'');
                    }
                    if (preg_match('/^(App|Domain)\\\\/i',$name)) $references[$name]=true;
                }
                if ($kind===T_STRING && $namespace!=='' && !in_array(strtolower($prev), ['function','case','->','?->','::'], true) && $next!==':') {
                    $candidate=$aliases[$lower]??($namespace.'\\'.$value);
                    if (isset($classFiles[strtolower($candidate)]) && $classFiles[strtolower($candidate)]!==$path) $references[$candidate]=true;
                }
                if ($kind===T_CONSTANT_ENCAPSED_STRING) {
                    $literal=self::literal($token);
                    if ($literal!==null && isset($owners[$literal])) $tableRefs[$literal][]=$line;
                }
                if ($next==='(' && in_array($prev,['::','->','?->'],true)) {
                    if (in_array($lower,self::READ,true)) $reads[]=$line;
                    if (in_array($lower,array_map('strtolower',self::WRITE),true)) $writes[]=$line;
                    if (in_array($lower,self::TX,true)) $tx[]=['operation'=>$lower,'line'=>$line];
                    $receiver=strtolower(ltrim(self::value($tokens[$i-2]??null),'\\'));
                    $schema=$receiver==='schema'||str_ends_with($receiver,'\\schema');
                    if (str_starts_with($path,'database/migrations/') && $schema && in_array($lower,['create','rename'],true)) {
                        $table=self::literal($tokens[$i+2]??null);
                        if ($lower==='rename' || $table===null) $violations[]=$path.':'.$line.': schema create/rename requires explicit ownership review';
                        elseif (isset($created[$table])) $violations[]=$path.':'.$line.': duplicate table '.$table;
                        else $created[$table]=$path;
                    }
                    if (in_array($lower,self::TABLE_METHODS,true)) {
                        $table=self::literal($tokens[$i+2]??null);
                        if ($table===null && in_array($lower,['table','from','join','leftjoin','rightjoin','crossjoin'],true)) $dynamic[]=['file'=>$path,'line'=>$line,'operation'=>$lower];
                        if ($lower==='table' && ($receiver==='db'||str_ends_with($receiver,'\\db')) && $table!==null && !isset($owners[$table])) $violations[]=$path.':'.$line.': unowned DB table '.$table;
                    }
                }
            }
            $edges=[];
            foreach (array_keys($references) as $class) {
                $target=$classFiles[strtolower($class)]??null;
                if ($target!==null && $target!==$path) $edges[$target]=true;
                elseif ($target===null && preg_match('/^(App|Domain)\\\\/i',$class)) $unresolved[]=$class;
                foreach ($models as $model=>$table) {
                    if (strcasecmp($model,$class)===0 && isset($owners[$table])) $tableRefs[$table]??=[];
                }
            }
            foreach ($tableRefs as $table=>$lines) {
                $tableFiles[$table][$path]=['literal_lines'=>array_values(array_unique($lines)),'read_signals'=>$reads,'write_signals'=>$writes,'classification'=>'candidate-file-level'];
            }
            if ($tx) $transactions[$path]=$tx;
            $targets=array_keys($edges);sort($targets);
            $unresolved=array_values(array_unique($unresolved));sort($unresolved);
            $records[$path]=['dependencies'=>$targets,'unresolved_named_references'=>$unresolved,'table_candidates'=>array_keys($tableRefs),'read_signals'=>$reads,'write_signals'=>$writes];
        }
        foreach ($owners as $table=>$entry) {
            if (!is_string($entry['owner']??null) || $entry['owner']==='' || !in_array($entry['source']??null,['migration','framework'],true)) $violations[]='Invalid owner: '.$table;
            if (($entry['source']??null)==='migration' && !isset($created[$table])) $violations[]='Registry table missing migration: '.$table;
            if (($entry['source']??null)==='framework' && $table!=='migrations') $violations[]='Unexpected framework table: '.$table;
        }
        foreach ($created as $table=>$path) if (!isset($owners[$table])) $violations[]='Unowned migration table: '.$table.' in '.$path;
        foreach ($models as $model=>$table) {
            if (!isset($classFiles[strtolower($model)])) $violations[]='Model registry missing source: '.$model;
            if (!isset($owners[$table])) $violations[]='Model points to unowned table: '.$table;
        }
        foreach ($classFiles as $class=>$path) if (str_starts_with($path,'app/Models/') && !in_array($class,array_map('strtolower',array_keys($models)),true)) $violations[]='Unmapped model: '.$path;
        ksort($created);ksort($tableFiles);sort($violations);
        return ['schemaVersion'=>1,'files'=>count($sources),'migration_tables'=>$created,'table_owners'=>$owners,'source_dependencies'=>$records,'table_access_candidates'=>$tableFiles,'transaction_sites'=>$transactions,'dynamic_table_candidates'=>$dynamic,'violations'=>array_values(array_unique($violations))];
    }
}
