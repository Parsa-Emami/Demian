<?php
declare(strict_types=1);
namespace App\Console\Commands;

use App\Infrastructure\Tenancy\DatabaseAnalyticsEvents;
use Domain\Tenancy\Scope;
use Domain\Tenancy\TenantId;
use Illuminate\Console\Command;

final class TenantAnalyticsPurgeCommand extends Command
{
    protected $signature='dea:analytics-purge {tenant}';
    protected $description='Purge at most 1000 expired tenant analytics fixture events';

    public function handle(DatabaseAnalyticsEvents $events): int
    {
        if (!app()->environment('testing')) return self::FAILURE;
        try {
            $tenant=new TenantId((string)$this->argument('tenant'));
            $result=$events->purge(Scope::tenant($tenant),$tenant);
            $this->line(json_encode($result,JSON_THROW_ON_ERROR));
            return $result['more']?self::FAILURE:self::SUCCESS;
        } catch (\DomainException|\InvalidArgumentException|\JsonException) {return self::FAILURE;}
    }
}
