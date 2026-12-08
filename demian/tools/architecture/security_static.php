<?php
declare(strict_types=1);

// Targeted token-aware SAST: no dynamic PHP execution or shell process calls in HTTP boundary code.
function dangerousHttpTokens(string $source): array {
    $tokens=array_values(array_filter(token_get_all($source),fn($t)=>!is_array($t)||!in_array($t[0],[T_WHITESPACE,T_COMMENT,T_DOC_COMMENT],true)));
    $findings=[];
    foreach ($tokens as $i=>$token) {
        if (!is_array($token)) continue;
        if ($token[0]===T_EVAL) {$findings[]='dynamic-evaluation';continue;}
        if (!in_array($token[0],[T_STRING,T_NAME_FULLY_QUALIFIED],true)) continue;
        $name=strtolower(ltrim($token[1],'\\'));
        if (!in_array($name,['exec','shell_exec','system','passthru','popen','proc_open'],true) || ($tokens[$i+1]??null)!=='(') continue;
        $previous=$tokens[$i-1]??null;
        if (is_array($previous)&&in_array($previous[0],[T_OBJECT_OPERATOR,T_NULLSAFE_OBJECT_OPERATOR,T_DOUBLE_COLON,T_FUNCTION],true)) continue;
        $findings[]='process-execution';
    }
    return $findings;
}
if (in_array('--self-test',$argv,true)) {
    if (dangerousHttpTokens('<?php eval($input);')!==['dynamic-evaluation'] ||
        dangerousHttpTokens('<?php \\shell_exec($input);')!==['process-execution'] ||
        dangerousHttpTokens('<?php $obj->exec(); /* eval() */ $s="shell_exec()";')!==[]) exit(2);
    echo "Targeted SAST negative fixtures passed.\n";
    exit(0);
}
$root=dirname(__DIR__,2).'/app/Http';
$files=new RecursiveIteratorIterator(new RecursiveDirectoryIterator($root,FilesystemIterator::SKIP_DOTS));
$count=0;$failed=false;
foreach ($files as $file) {
    if (!$file->isFile()||$file->isLink()||$file->getExtension()!=='php') continue;
    $count++;
    foreach (dangerousHttpTokens(file_get_contents($file->getPathname())) as $code) {
        fwrite(STDERR,$code.': '.substr($file->getPathname(),strlen($root)+1)."\n");$failed=true;
    }
}
if ($failed||$count===0) exit(1);
echo "Targeted HTTP SAST passed: $count files.\n";
