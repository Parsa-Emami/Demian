<?php
declare(strict_types=1);
namespace App\Infrastructure\Tenancy;

use App\Application\Tenancy\ContextDenied;
use App\Application\Tenancy\ResolvedTenant;
use App\Application\Tenancy\StaffSessionService;
use App\Services\Arcade\CafeAccess;
use App\Services\Arcade\InCafeCouponService;
use Domain\Shared\Clock;
use Domain\Tenancy\Staff\StaffRole;
use Illuminate\Support\Facades\DB;
use SensitiveParameter;

final readonly class DatabaseTenantCashier
{
    public function __construct(private StaffSessionService $sessions,private InCafeCouponService $coupons,private Clock $clock) {}

    private function authorized(string $host,#[SensitiveParameter] string $token,callable $operation): mixed
    {
        // No real legacy ownership/cutover authorization has been supplied.
        if (!app()->environment('testing') || config('demian-coupons.dea21_fixture_enabled')!==true) throw new ContextDenied();
        return DB::transaction(function () use ($host,$token,$operation): mixed {
            $actor=$this->sessions->authenticate($host,$token);
            if ($actor->role!==StaffRole::Cashier || !$actor->branchId || !$actor->branchRevision) throw new ContextDenied();
            if (DB::table('dea_legacy_migrations')->where('tenant_id',$actor->tenantId->value)->lockForUpdate()->first()) throw new ContextDenied();
            $branch=DB::table('dea_cashier_branch_links')->where('tenant_id',$actor->tenantId->value)->where('branch_id',$actor->branchId->value)->lockForUpdate()->first();
            $link=DB::table('dea_cashier_membership_links')->where('tenant_id',$actor->tenantId->value)->where('membership_id',$actor->membershipId->value)->where('branch_id',$actor->branchId->value)->lockForUpdate()->first();
            if (!$branch || !$link || !$this->evidence($branch->evidence_digest) || !$this->evidence($link->evidence_digest)) throw new ContextDenied();
            $legacy=DB::table('arcade_cashier_staff')->where('id',$link->legacy_cashier_id)->lockForUpdate()->first();
            if (!$legacy || $legacy->role!=='cashier' || $legacy->branch_id!==$branch->legacy_branch || !CafeAccess::allows($legacy,'coupon.redeem')) throw new ContextDenied();
            return $operation($actor,$branch,$legacy);
        },3);
    }
    private function evidence(string $digest): bool { return preg_match('/\A[0-9a-f]{64}\z/D',$digest)===1; }
    private function audit(ResolvedTenant $actor,string $permission): void
    {
        DB::table('dea_authorization_audit')->insert(['tenant_id'=>$actor->tenantId->value,'actor_staff_id'=>$actor->staffId->value,'actor_membership_id'=>$actor->membershipId->value,'actor_role'=>$actor->role->value,'permission'=>$permission,'resource_id'=>$actor->branchId->value,'resource_revision'=>$actor->branchRevision,'occurred_at'=>TenantRows::stamp($this->clock->now())]);
    }
    private function coupon(ResolvedTenant $actor,#[SensitiveParameter] string $code): object
    {
        if (!preg_match('/\ADMC-[A-F0-9]{32}\z/D',$code)) throw new ContextDenied();
        $coupon=DB::table('arcade_coupons')->where('code_hash',hash('sha256',$code))->lockForUpdate()->first();
        if (!$coupon) throw new ContextDenied();
        $link=DB::table('dea_cashier_coupon_links')->where('coupon_id',$coupon->id)->where('tenant_id',$actor->tenantId->value)->where('branch_id',$actor->branchId->value)->lockForUpdate()->first();
        if (!$link || !$this->evidence($link->evidence_digest)) throw new ContextDenied();
        return $coupon;
    }
    public function dashboard(string $host,#[SensitiveParameter] string $token): array
    {
        return $this->authorized($host,$token,function (ResolvedTenant $actor): array {
            $row=DB::table('dea_branches')->where('tenant_id',$actor->tenantId->value)->where('id',$actor->branchId->value)->first();
            if (!$row) throw new ContextDenied();
            $this->audit($actor,'cashier.dashboard.read');
            return ['branch'=>['id'=>$actor->branchId->value,'name'=>$row->name,'revision'=>$actor->branchRevision],'role'=>'cashier','mode'=>'isolated-fixture','production_authorized'=>false];
        });
    }
    public function inspect(string $host,#[SensitiveParameter] string $token,#[SensitiveParameter] string $code): array
    {
        return $this->authorized($host,$token,function (ResolvedTenant $actor,object $branch) use ($code): array {
            $this->coupon($actor,$code);
            $result=$this->coupons->inspect($code);
            if ($result['quiet_branch']!==null && $result['quiet_branch']!==$branch->legacy_branch) throw new ContextDenied();
            $this->audit($actor,'cashier.coupon.inspect');
            return array_intersect_key($result,array_flip(['state','percent','currency','minimum_minor','cap_minor','expires_at']));
        });
    }
    public function redeem(string $host,#[SensitiveParameter] string $token,#[SensitiveParameter] string $code,#[SensitiveParameter] string $ticket,int $subtotal,string $requestKey,string $currency): array
    {
        if (!preg_match('/\A[A-Za-z0-9][A-Za-z0-9._:\/-]{3,63}\z/D',$ticket) || !preg_match('/\A[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\z/D',$requestKey) || $subtotal<1 || $subtotal>1000000000000 || !preg_match('/\A[A-Z]{3}\z/D',$currency)) throw new ContextDenied();
        return $this->authorized($host,$token,function (ResolvedTenant $actor,object $branch,object $legacy) use ($code,$ticket,$subtotal,$requestKey,$currency): array {
            $coupon=$this->coupon($actor,$code);
            if ($coupon->currency!==$currency) throw new ContextDenied();
            $result=$this->coupons->redeem((int)$legacy->id,$code,$ticket,$subtotal,$requestKey);
            $receipt=DB::table('arcade_coupon_redemptions')->where('id',$result['receipt_id'])->lockForUpdate()->first();
            if (!$receipt || (int)$receipt->coupon_id!==(int)$coupon->id || (int)$receipt->cashier_id!==(int)$legacy->id || $receipt->branch_id!==$branch->legacy_branch || $receipt->currency!==$currency || $receipt->channel!=='in_cafe' || (int)$receipt->subtotal_minor!==$subtotal || (int)$receipt->discount_minor!==(int)$result['discount_minor'] || (int)$receipt->discount_minor<1 || (int)$receipt->discount_minor>$subtotal) throw new ContextDenied();
            $record=['receipt_id'=>(int)$receipt->id,'tenant_id'=>$actor->tenantId->value,'branch_id'=>$actor->branchId->value,'membership_id'=>$actor->membershipId->value,'request_key'=>$requestKey,'coupon_id'=>(int)$coupon->id];
            if ($result['idempotent_replay']) {
                $query=DB::table('dea_cashier_receipt_links');
                foreach ($record as $key=>$value) $query->where($key,$value);
                if (!$query->lockForUpdate()->first()) throw new ContextDenied();
            } else DB::table('dea_cashier_receipt_links')->insert($record);
            $this->audit($actor,$result['idempotent_replay']?'cashier.coupon.retry':'cashier.coupon.redeem');
            return $result;
        });
    }
}
