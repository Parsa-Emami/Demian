<?php
declare(strict_types=1);
if (getenv('CI')!=='true' || count($argv)!==4 || !preg_match('/\A[0-9a-f]{40}\z/D',getenv('GITHUB_SHA')?:'') || !in_array($argv[2],['sqlite','mysql'],true)) exit(2);
[$script,$junit,$backend,$output]=$argv;
$doc=new DOMDocument();
if (!$doc->load($junit,LIBXML_NONET) || $doc->doctype!==null) exit(3);
$xpath=new DOMXPath($doc);$cases=$xpath->query('//testcase');
if ($cases===false || $cases->length<1) exit(3);
$expected=['test_financial_acceptance_exact_currency_totals_credit_and_nonsettlement','test_financial_acceptance_rejects_drift_and_missing_outbox'];
$seen=[];$assertions=0;
foreach ($cases as $case) {
    if (!$case instanceof DOMElement || $xpath->query('failure|error|skipped',$case)->length!==0) exit(3);
    if ($case->getAttribute('class')!=='Tests\Feature\TenantFinancialAcceptanceTest') continue;
    $name=$case->getAttribute('name');$n=$case->getAttribute('assertions');
    if (!in_array($name,$expected,true) || isset($seen[$name]) || !ctype_digit($n) || (int)$n<1) exit(3);
    $seen[$name]=true;$assertions+=(int)$n;
}
if (count($seen)!==count($expected)) exit(3);
$report=['schema'=>1,'phase'=>'DEA-34','sourceSha'=>getenv('GITHUB_SHA'),'backend'=>$backend,'status'=>'passed','tests'=>count($seen),'assertions'=>$assertions,'suiteTests'=>$cases->length,'productionAuthorized'=>false,'independentReview'=>false,'externalProviderVerified'=>false];
if (!is_dir(dirname($output)) && !mkdir(dirname($output),0700,true)) exit(3);
if (file_put_contents($output,json_encode($report,JSON_THROW_ON_ERROR|JSON_PRETTY_PRINT).PHP_EOL)===false) exit(3);
echo json_encode($report,JSON_THROW_ON_ERROR).PHP_EOL;
