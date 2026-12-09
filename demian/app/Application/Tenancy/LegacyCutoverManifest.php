<?php
declare(strict_types=1);
namespace App\Application\Tenancy;

use Domain\Tenancy\TenantId;
use InvalidArgumentException;

final readonly class LegacyCutoverManifest
{
    public function __construct(public TenantId $tenant,public int $tenantRevision,public string $sourceDigest,public string $ownershipEvidence,public string $backupEvidence,public string $writeFenceEvidence,public string $financialEvidence,public array $tables)
    {
        if ($tenantRevision<1 || $tables===[] || count($tables)>1000) throw new InvalidArgumentException('Invalid cutover manifest.');
        foreach ([$sourceDigest,$ownershipEvidence,$backupEvidence,$writeFenceEvidence,$financialEvidence] as $digest) self::assertDigest($digest);
        foreach ($tables as $name=>$entry) {
            if (!is_string($name) || !preg_match('/\A(?:arcade|event)_[a-z0-9_]{1,56}\z/D',$name) || !is_array($entry) || array_keys($entry)!==['tenant_id','count','chain','evidence','disposition'] || $entry['tenant_id']!==$tenant->value || !is_int($entry['count']) || $entry['count']<0 || $entry['disposition']!=='preserve_source_and_index' || !is_string($entry['chain']) || !is_string($entry['evidence'])) throw new InvalidArgumentException('Invalid table ownership declaration.');
            self::assertDigest($entry['chain']);self::assertDigest($entry['evidence']);
        }
    }
    private static function assertDigest(string $v): void
    {
        if (!preg_match('/\A[0-9a-f]{64}\z/D',$v)) throw new InvalidArgumentException('Invalid cutover evidence digest.');
    }
    public function snapshot(): array
    {
        $tables=$this->tables;ksort($tables);
        return ['schema'=>1,'tenant_id'=>$this->tenant->value,'tenant_revision'=>$this->tenantRevision,'source_digest'=>$this->sourceDigest,'ownership_evidence'=>$this->ownershipEvidence,'backup_evidence'=>$this->backupEvidence,'write_fence_evidence'=>$this->writeFenceEvidence,'financial_evidence'=>$this->financialEvidence,'tables'=>$tables];
    }
    public function digest(): string
    {
        return hash('sha256',json_encode($this->snapshot(),JSON_THROW_ON_ERROR|JSON_UNESCAPED_SLASHES));
    }
}
