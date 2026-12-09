<?php
declare(strict_types=1);
// CI-only; publish aggregate test metadata, never test stdout or credentials.
if (getenv('CI')!=='true' || count($argv)!==4 || !preg_match('/\A[0-9a-f]{40}\z/D',getenv('GITHUB_SHA')?:'') || !in_array($argv[2],['sqlite','mysql'],true)) exit(2);
[$script,$junit,$backend,$output]=$argv;
$doc=new DOMDocument();
if (!$doc->load($junit,LIBXML_NONET) || $doc->doctype!==null) exit(3);
$xpath=new DOMXPath($doc);
$cases=$xpath->query('//testcase');
if ($cases===false || $cases->length<1) exit(3);
$cert=0;$assertions=0;$allAssertions=0;$skipped=0;
foreach ($cases as $case) {
    if (!$case instanceof DOMElement || $xpath->query('failure|error',$case)->length!==0) exit(3);
    $isSkipped=$xpath->query('skipped',$case)->length!==0;
    if ($isSkipped) $skipped++;
    $n=$case->getAttribute('assertions');
    if (!ctype_digit($n)) exit(3);
    $allAssertions+=(int)$n;
    if ($case->getAttribute('class')==='Tests\Feature\OperationalCertificationTest') {
        if ($isSkipped || (int)$n<1 || $case->getAttribute('name')!=='test_combined_certification_preserves_currency_and_tenant_boundaries_and_detects_drift') exit(3);
        $cert++;$assertions+=(int)$n;
    }
}
if ($cert!==1 || $assertions<1) exit(3);
$report=['schema'=>1,'phase'=>'DEA-CLOSURE-03','sourceSha'=>getenv('GITHUB_SHA'),'backend'=>$backend,'status'=>'passed','suiteTests'=>$cases->length,'suiteAssertions'=>$allAssertions,'suiteSkipped'=>$skipped,'certificationTests'=>$cert,'certificationAssertions'=>$assertions,'productionAuthorized'=>false,'independentReview'=>false];
if (!is_dir(dirname($output)) && !mkdir(dirname($output),0700,true)) exit(3);
if (file_put_contents($output,json_encode($report,JSON_THROW_ON_ERROR|JSON_PRETTY_PRINT).PHP_EOL)===false) exit(3);
echo json_encode($report,JSON_THROW_ON_ERROR).PHP_EOL;
