<?php
declare(strict_types=1);
namespace Tests\Feature;

use App\Application\Tenancy\ContextDenied;
use App\Http\Tenancy\TenantConfigurationController;
use App\Infrastructure\Tenancy\DatabaseOrganizationOwner;
use App\Infrastructure\Tenancy\DatabaseTenantConfiguration;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;
use Tests\Support\Dea21Fixture as F;
use Tests\TestCase;

final class TenantConfigurationTest extends TestCase
{
    use RefreshDatabase;
    private const OFF=['staff_invitation_preview'=>false,'competition_preview'=>false,'report_preview'=>false];

    protected function setUp(): void
    {
        parent::setUp();
        config(['demian-coupons.dea24_fixture_enabled'=>true]);
        Route::match(['GET','POST'],'/_dea24-fixture/configuration',TenantConfigurationController::class);
    }
    private function url($p): string { return 'https://'.$p->host->value.'/_dea24-fixture/configuration'; }
    private function headers(string $token): array { return ['Authorization'=>'Bearer '.$token]; }
    private function denies(callable $fn): void
    {
        try {$fn();self::fail('Invalid configuration operation accepted.');} catch (ContextDenied) {}
    }
    public function test_versioned_settings_interoperate_with_legacy_owner_and_rollback_is_append_only(): void
    {
        [$a,$oa]=F::tenant(1);[$b,$ob]=F::tenant(2);
        $s=app(DatabaseTenantConfiguration::class);$legacy=app(DatabaseOrganizationOwner::class);
        $h=$a->host->value;$flags=array_replace(self::OFF,['competition_preview'=>true]);
        $old=$s->read($h,$oa);
        self::assertSame(self::OFF,$old['flags']);self::assertSame(1,$old['revision']);
        $this->postJson($this->url($a),['action'=>'update','locale'=>'en','timezone'=>'Europe/London','flags'=>$flags,'revision'=>1],$this->headers($oa))->assertOk()->assertJsonPath('revision',2);
        self::assertSame(['locale'=>'en','timezone'=>'Europe/London','revision'=>2],$legacy->dashboard($h,$oa)['settings']);
        self::assertSame(['locale'=>'fa','timezone'=>'Asia/Tehran','revision'=>3],$legacy->updateSettings($h,$oa,'fa','Asia/Tehran',2));
        self::assertSame($flags,$s->read($h,$oa)['flags']);
        $this->postJson($this->url($a),['action'=>'rollback','revision'=>3,'target_revision'=>1],$this->headers($oa))->assertOk()->assertJsonPath('revision',4);
        self::assertSame(array_replace($old,['revision'=>4]),$s->read($h,$oa));
        self::assertSame(4,DB::table('dea_organization_config_versions')->where('tenant_id',$a->tenantId->value)->count());
        $this->assertDatabaseHas('dea_organization_config_versions',['tenant_id'=>$a->tenantId->value,'revision'=>4,'restored_from'=>1,'action'=>'rollback']);
        self::assertSame(1,$s->read($b->host->value,$ob)['revision']);
        self::assertSame(1,DB::table('dea_authorization_audit')->where('permission','owner.settings.rollback')->count());
    }

    public function test_invalid_configuration_roles_selectors_and_preview_gates_fail_closed(): void
    {
        [$a,$oa]=F::tenant(1);[$b,$ob]=F::tenant(2);[, $cashier]=F::cashier($a,$oa,3,'checkout-1');
        $url=$this->url($a);$h=$this->headers($oa);$s=app(DatabaseTenantConfiguration::class);
        $body=['action'=>'update','locale'=>'en','timezone'=>'Europe/London','flags'=>self::OFF,'revision'=>1];
        foreach ([$ob,$cashier] as $token) $this->getJson($url,$this->headers($token))->assertForbidden();
        $this->getJson($url.'?tenant_id='.$b->tenantId->value,$h)->assertForbidden();
        $this->postJson($url,array_replace($body,['locale'=>'xx']),$h)->assertForbidden();
        $this->postJson($url,array_replace($body,['timezone'=>'bad-zone']),$h)->assertForbidden();
        $this->postJson($url,array_replace($body,['flags'=>self::OFF+['financial_enabled'=>true]]),$h)->assertForbidden();
        $this->postJson($url,array_replace($body,['flags'=>array_replace(self::OFF,['competition_preview'=>1])]),$h)->assertForbidden();
        $this->postJson($url,array_replace($body,['revision'=>0]),$h)->assertForbidden();
        self::assertSame(0,DB::table('dea_organization_config_versions')->count());
        $flags=array_replace(self::OFF,['competition_preview'=>true]);
        $s->update($a->host->value,$oa,'en','Europe/London',$flags,1);
        self::assertSame(self::OFF,$s->effectivePreviews($a->host->value,$oa));
        config(['demian-coupons.dea23_fixture_enabled'=>true]);
        self::assertSame($flags,$s->effectivePreviews($a->host->value,$oa));
        self::assertSame(self::OFF,$s->effectivePreviews($b->host->value,$ob));
        config(['demian-coupons.dea24_fixture_enabled'=>false]);
        self::assertSame(self::OFF,$s->effectivePreviews($a->host->value,$oa));
        $this->postJson($url,$body,$h)->assertForbidden();
        self::assertSame(0,DB::table('dea_provisioning')->where('financial_enabled',true)->count());
    }

    public function test_history_drift_is_rejected_without_overwriting_existing_settings(): void
    {
        [$a,$oa]=F::tenant(1);$s=app(DatabaseTenantConfiguration::class);$h=$a->host->value;
        $s->update($h,$oa,'en','Europe/London',self::OFF,1);
        DB::table('dea_organization_config_versions')->where('tenant_id',$a->tenantId->value)->where('revision',2)->update(['competition_preview'=>true]);
        $this->denies(fn()=>$s->read($h,$oa));
        $this->denies(fn()=>$s->rollback($h,$oa,1,2));
        self::assertSame(2,(int)DB::table('dea_owner_settings')->where('tenant_id',$a->tenantId->value)->value('revision'));
        self::assertSame(2,DB::table('dea_organization_config_versions')->count());
    }
}
