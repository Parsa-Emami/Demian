<?php

declare(strict_types=1);

namespace Tests\Unit;

use PHPUnit\Framework\TestCase;

final class TenantIsolationAcceptanceContractTest extends TestCase
{
    public function test_candidate_matrix_explicitly_blocks_unverified_runtime_surfaces(): void
    {
        $root=dirname(__DIR__,2);
        $matrix=json_decode(file_get_contents($root.'/docs/enterprise-architecture/tenant-isolation-acceptance.json'),true,512,JSON_THROW_ON_ERROR);
        self::assertSame('DEA-16',$matrix['phase']);
        self::assertFalse($matrix['productionAuthorized']);
        self::assertFalse($matrix['tenantOnboardingAuthorized']);
        self::assertSame('BLOCKED_PENDING_ACCEPTANCE',$matrix['status']);
        self::assertCount(15,$matrix['checks']);
        self::assertSame(array_map(fn($n)=>sprintf('ISO-%02d',$n),range(1,15)),array_column($matrix['checks'],'id'));
        foreach ($matrix['checks'] as $check) {
            self::assertContains($check['status'],['CI_REQUIRED','EXTERNAL_REQUIRED','NOT_IMPLEMENTED']);
            self::assertNotEmpty($check['evidence']);
        }
        self::assertSame('NOT_IMPLEMENTED',$matrix['checks'][11]['status']);
    }
}
