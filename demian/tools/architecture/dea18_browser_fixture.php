<?php

declare(strict_types=1);

use App\Application\Tenancy\HostName;
use App\Application\Tenancy\ProvisioningApproval;
use App\Application\Tenancy\ProvisioningPlan;
use App\Application\Tenancy\StaffSessionService;
use App\Application\Tenancy\TenantAdministration;
use App\Http\Tenancy\OwnerDashboardController;
use App\Http\Tenancy\AdminDashboardController;
use App\Http\Tenancy\BranchManagerDashboardController;
use App\Http\Tenancy\TenantCashierController;
use App\Http\Tenancy\StaffLifecycleController;
use App\Http\Tenancy\TenantConfigurationController;
use Tests\Support\Dea21Fixture as F;
use App\Infrastructure\Tenancy\DatabaseOrganizationOwner;
use Domain\Tenancy\Branch\BranchState;
use App\Infrastructure\Tenancy\DatabaseIdentityProvisioner;
use App\Infrastructure\Tenancy\DatabaseTenantProvisioning;
use Domain\Shared\Clock;
use Domain\Tenancy\Branch\BranchId;
use Domain\Tenancy\OrganizationName;
use Domain\Tenancy\Scope;
use Domain\Tenancy\Staff\MembershipId;
use Domain\Tenancy\Staff\MembershipState;
use Domain\Tenancy\Staff\StaffId;
use Domain\Tenancy\Staff\StaffRole;
use Domain\Tenancy\TenantId;
use Illuminate\Contracts\Console\Kernel as ConsoleKernel;
use Illuminate\Contracts\Http\Kernel as HttpKernel;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;

$database=getenv('DB_DATABASE');
if (getenv('CI')!=='true' || getenv('APP_ENV')!=='testing' || getenv('DB_CONNECTION')!=='sqlite' || getenv('DB_URL') || !is_string($database) || !is_file($database) || realpath($database)!==$database || dirname(dirname($database))!==realpath(sys_get_temp_dir()) || !str_starts_with(basename(dirname($database)),'dea18-browser-') || basename($database)!=='database.sqlite') exit(2);
require __DIR__.'/../../vendor/autoload.php';
$app=require __DIR__.'/../../bootstrap/app.php';
if (PHP_SAPI==='cli-server') {
    if (($_SERVER['REMOTE_ADDR']??'')!=='127.0.0.1' || !in_array(parse_url($_SERVER['REQUEST_URI']??'',PHP_URL_PATH),['/_dea18-fixture/dashboard','/_dea19-fixture/dashboard','/_dea20-fixture/dashboard','/_dea21-fixture/cashier','/_dea22-fixture/staff','/_dea24-fixture/configuration'],true)) { http_response_code(404);return; }
    $app->make(HttpKernel::class)->bootstrap();
    if (DB::connection()->getDatabaseName()!==$database) exit(2);
    Route::get('/_dea18-fixture/dashboard',OwnerDashboardController::class);
    Route::get('/_dea19-fixture/dashboard',AdminDashboardController::class);
    Route::get('/_dea20-fixture/dashboard',BranchManagerDashboardController::class);
    F::enable();
    Route::match(['GET','POST'],'/_dea21-fixture/cashier',TenantCashierController::class);
    config(['demian-coupons.dea22_fixture_enabled'=>true,'demian-coupons.dea24_fixture_enabled'=>true]);
    Route::post('/_dea22-fixture/staff',StaffLifecycleController::class);
    Route::match(['GET','POST'],'/_dea24-fixture/configuration',TenantConfigurationController::class);
    $app->handleRequest(Request::capture());
    return;
}
if (PHP_SAPI!=='cli' || ($argv[1]??'')!=='seed') exit(2);
$app->make(ConsoleKernel::class)->bootstrap();
if (DB::connection()->getDatabaseName()!==$database) exit(2);
function uid(int $kind,int $n): string { return $kind.'2345678-1234-4abc-8def-123456789ab'.$n; }
$platform=Scope::platform();$password='Fixture-only-dea18-browser-2026';$rows=[];
foreach ([1,2] as $n) {
    $name=$n===1?'Cafe A <img src=x onerror=alert(1)>':'Cafe B';
    $p=new ProvisioningPlan(new TenantId(uid(1,$n)),new OrganizationName($name),new StaffId(uid(3,$n)),new MembershipId(uid(4,1)),new BranchId(uid(2,1)),new OrganizationName('Branch'),new HostName('cafe'.$n.'.example.test'));
    app(DatabaseIdentityProvisioner::class)->createStaff($platform,$p->ownerId,'fixture.owner'.$n,$password);
    $provision=app(DatabaseTenantProvisioning::class);
    $provision->prepare($platform,$p);
    $provision->activate($platform,$p,new ProvisioningApproval($p->tenantId,$p->host,$p->fingerprint(),str_repeat('a',64),app(Clock::class)->now()));
    $token=app(StaffSessionService::class)->signIn($p->host->value,'fixture.owner'.$n,$password,$p->ownerMembershipId)->token();
    $rows[$n]=['host'=>$p->host->value,'tenant'=>$p->tenantId->value,'name'=>$name,'token'=>$token];
    {
        $staff=new StaffId(uid(3,$n+2));$membership=new MembershipId(uid(4,3));
        app(DatabaseIdentityProvisioner::class)->createStaff($platform,$staff,'fixture.admin'.$n,$password);
        $admin=app(TenantAdministration::class);
        $admin->invite($p->host->value,$token,$membership,$staff,StaffRole::OrganizationAdmin,null);
        $admin->changeMembership($p->host->value,$token,$membership,MembershipState::Active,1);
        $rows[$n]['admin']=app(StaffSessionService::class)->signIn($p->host->value,'fixture.admin'.$n,$password,$membership)->token();
    }
    $staff=new StaffId(uid(3,$n+4));$membership=new MembershipId(uid(4,5));
    $admin=app(TenantAdministration::class);
    app(DatabaseIdentityProvisioner::class)->createStaff($platform,$staff,'fixture.manager'.$n,$password);
    $admin->invite($p->host->value,$token,$membership,$staff,StaffRole::BranchManager,$p->branchId);
    $admin->changeMembership($p->host->value,$token,$membership,MembershipState::Active,1);
    $rows[$n]['manager']=app(StaffSessionService::class)->signIn($p->host->value,'fixture.manager'.$n,$password,$membership)->token();
    if ($n===1) {
        $branch=new BranchId(uid(2,2));$owner=app(DatabaseOrganizationOwner::class);
        $owner->registerBranch($p->host->value,$token,$branch,new OrganizationName('Sibling <img src=x onerror=alert(1)>'));
        $owner->changeBranch($p->host->value,$token,$branch,BranchState::Active,1);
        $staff=new StaffId(uid(3,7));$membership=new MembershipId(uid(4,7));
        app(DatabaseIdentityProvisioner::class)->createStaff($platform,$staff,'fixture.sibling',$password);
        $admin->invite($p->host->value,$token,$membership,$staff,StaffRole::BranchManager,$branch);
        $admin->changeMembership($p->host->value,$token,$membership,MembershipState::Active,1);
        $rows[$n]['sibling']=app(StaffSessionService::class)->signIn($p->host->value,'fixture.sibling',$password,$membership)->token();
        $rows[$n]['siblingBranch']=$branch->value;
        $staff=new StaffId(uid(3,8));$membership=new MembershipId(uid(4,8));
        app(DatabaseIdentityProvisioner::class)->createStaff($platform,$staff,'fixture.cashier',$password);
        $admin->invite($p->host->value,$token,$membership,$staff,StaffRole::Cashier,$p->branchId);
        $admin->changeMembership($p->host->value,$token,$membership,MembershipState::Active,1);
        $rows[$n]['cashier']=app(StaffSessionService::class)->signIn($p->host->value,'fixture.cashier',$password,$membership)->token();
    }
}
F::enable();
foreach ([1,2] as $n) {
    [$p,$owner]=F::tenant($n);
    [, $cashier]=F::cashier($p,$owner,$n+10,'checkout-'.$n);
    [, $code]=F::coupon($p,$n+10);
    $staff=new StaffId(F::id(3,$n+20));$member=new MembershipId(F::id(4,$n+20));$login='fixture.browser.invitation'.$n;
    app(DatabaseIdentityProvisioner::class)->createStaff(Scope::platform(),$staff,$login,F::PASSWORD);
    $rows[$n]['invitation']=['staff'=>$staff->value,'member'=>$member->value,'login'=>$login,'password'=>F::PASSWORD];
    $rows[$n]['checkout']=['host'=>$p->host->value,'owner'=>$owner,'token'=>$cashier,'code'=>$code,'branch'=>$p->branchId->value];
}
echo json_encode(array_values($rows),JSON_THROW_ON_ERROR);
