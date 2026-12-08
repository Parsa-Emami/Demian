<?php
declare(strict_types=1);
namespace Tests\Feature;

use App\Infrastructure\Tenancy\DatabaseTenantCompetitions;
use App\Infrastructure\Tenancy\DatabaseTenantConfiguration;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\Support\Dea21Fixture as F;
use Tests\TestCase;

final class TenantLocalizationTest extends TestCase
{
    use RefreshDatabase;

    private function deny(callable $fn): void
    {
        try {$fn();self::fail('Invalid localization operation accepted.');} catch (\DomainException|\JsonException) {}
    }

    public function test_frozen_clock_survives_locale_change_and_rejects_cross_tenant_and_tamper(): void
    {
        [$a,$oa]=F::tenant(1);[$b,$ob]=F::tenant(2);
        config(['demian-coupons.dea23_fixture_enabled'=>true,'dea-localization.fixture_enabled'=>true]);
        $c=app(DatabaseTenantCompetitions::class);$s=app(DatabaseTenantConfiguration::class);
        $h=$a->host->value;$s->updatePresentation($h,$oa,'en','Europe/London',1);
        $id=(string)Str::uuid();$from='2026-10-25T01:30:00+01:00';$to='2026-10-25T02:30:00+00:00';
        $this->deny(fn()=>$c->createLocal($h,$oa,$id,'dino-run','fixture-v1',$from,$to,1,'IRR',1000,1000));
        $this->deny(fn()=>$c->createLocal($h,$ob,$id,'dino-run','fixture-v1',$from,$to,2,'IRR',1000,1000));
        $c->createLocal($h,$oa,$id,'dino-run','fixture-v1',$from,$to,2,'IRR',1000,1000);
        $clock=$c->clockPresentation($h,$oa,$id);
        self::assertSame('tenant-wall-v1',$clock['clock_version']);
        self::assertSame('2026-10-25T00:30:00.000000Z',$clock['starts_at']);
        self::assertSame('2026-10-25T02:30:00.000000Z',$clock['ends_at']);
        self::assertSame(2,$clock['clock_terms']['configuration_revision']);
        $s->updatePresentation($h,$oa,'fa','Asia/Tehran',2);
        self::assertSame($clock,$c->clockPresentation($h,$oa,$id));
        $this->deny(fn()=>$c->clockPresentation($b->host->value,$ob,$id));
        $this->deny(fn()=>$c->createLocal($h,$oa,(string)Str::uuid(),'dino-run','fixture-v1',$from,$to,2,'IRR',1000,1000));
        DB::table('dea_competitions')->where('tenant_id',$a->tenantId->value)->where('id',$id)->update(['clock_digest'=>str_repeat('0',64)]);
        $this->deny(fn()=>$c->clockPresentation($h,$oa,$id));
        $this->deny(fn()=>$c->seal($h,$oa,$id));
        self::assertSame('open',DB::table('dea_competitions')->where('id',$id)->value('state'));
    }

    public function test_legacy_utc_calendar_remains_compatible_and_local_create_is_default_off(): void
    {
        [$a,$oa]=F::tenant(1);$id=\Tests\Support\Dea23Fixture::calendar($a,$oa);
        $c=app(DatabaseTenantCompetitions::class);
        self::assertSame('utc-window-v1',$c->clockPresentation($a->host->value,$oa,$id)['clock_version']);
        $this->deny(fn()=>$c->createLocal($a->host->value,$oa,(string)Str::uuid(),'dino-run','fixture-v1','2026-12-08T10:00:00+03:30','2026-12-08T11:00:00+03:30',1,'IRR',1000,1000));
        $c->seal($a->host->value,$oa,$id);$c->seal($a->host->value,$oa,$id);
        self::assertSame('sealed',DB::table('dea_competitions')->where('id',$id)->value('state'));
    }
}
