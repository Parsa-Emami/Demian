<?php
declare(strict_types=1);
namespace App\Infrastructure\Tenancy;

use App\Application\Tenancy\ContextDenied;
use Domain\Shared\Clock;
use Domain\Tenancy\Scope;
use Domain\Tenancy\Subscription\CommercialPlanTerms;
use Domain\Tenancy\TenantId;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;

final readonly class DatabaseCommercialPlans
{
    public function __construct(private Clock $clock) {}

    private function gate(): void
    {
        if (!app()->environment('testing') || config('demian-subscriptions.plans_fixture_enabled')!==true) throw new ContextDenied();
    }

    private function digest(array $data): string
    {
        return hash('sha256',json_encode($data,JSON_THROW_ON_ERROR));
    }

    private function code(string $code): void
    {
        if (!preg_match('/\A[a-z][a-z0-9-]{1,39}\z/D',$code)) throw new ContextDenied();
    }

    private function terms(string $code,int $version): array
    {
        $row=DB::table('dea_commercial_plan_versions')->where('code',$code)->where('version',$version)->first();
        if (!$row || $row->code!==$code) throw new ContextDenied();
        $terms=new CommercialPlanTerms($row->code,(int)$row->version,$row->currency,(int)$row->price_minor,$row->interval);
        $snapshot=$terms->snapshot();
        if ((int)$row->minor_digits!==$terms->minorDigits() || !hash_equals($row->terms_digest,$this->digest($snapshot))) throw new ContextDenied();
        return $snapshot+['terms_digest'=>$row->terms_digest,'published_at'=>$row->published_at];
    }

    public function publish(Scope $platform,string $code,int $expected,string $currency,int $priceMinor,string $interval): array
    {
        $platform->requirePlatform();$this->gate();
        if ($expected<0 || $expected===PHP_INT_MAX) throw new ContextDenied();
        $terms=new CommercialPlanTerms($code,$expected+1,$currency,$priceMinor,$interval);
        try {
            return DB::transaction(function () use ($code,$expected,$terms): array {
                $q=DB::table('dea_commercial_plans')->where('code',$code);
                $row=(clone $q)->lockForUpdate()->first();
                $at=TenantRows::stamp($this->clock->now());$snapshot=$terms->snapshot();
                if (!$row) {
                    if ($expected!==0) throw new ContextDenied();
                    DB::table('dea_commercial_plans')->insert(['code'=>$code,'current_version'=>1,'state'=>'active','created_at'=>$at,'changed_at'=>$at]);
                } else {
                    if ($row->code!==$code || $row->state!=='active' || (int)$row->current_version!==$expected || $at<$row->changed_at) throw new ContextDenied();
                    $old=$this->terms($code,$expected);
                    // A plan identity has stable denomination and billing cadence.
                    if ($old['currency']!==$terms->currency || $old['interval']!==$terms->interval) throw new ContextDenied();
                    if ($q->where('current_version',$expected)->update(['current_version'=>$terms->version,'changed_at'=>$at])!==1) throw new ContextDenied();
                }
                $record=$snapshot+['terms_digest'=>$this->digest($snapshot),'published_at'=>$at];
                DB::table('dea_commercial_plan_versions')->insert($record);
                DB::table('dea_commercial_plan_audit')->insert(['code'=>$code,'sequence'=>$terms->version,'action'=>'publish','version'=>$terms->version,'occurred_at'=>$at]);
                return $record;
            },3);
        } catch (UniqueConstraintViolationException) { throw new ContextDenied(); }
    }

    public function retire(Scope $platform,string $code,int $expected): void
    {
        $platform->requirePlatform();$this->gate();$this->code($code);
        if ($expected<1 || $expected===PHP_INT_MAX) throw new ContextDenied();
        DB::transaction(function () use ($code,$expected): void {
            $q=DB::table('dea_commercial_plans')->where('code',$code);
            $row=(clone $q)->lockForUpdate()->first();$at=TenantRows::stamp($this->clock->now());
            if (!$row || $row->code!==$code || $row->state!=='active' || (int)$row->current_version!==$expected || $at<$row->changed_at) throw new ContextDenied();
            $this->terms($code,$expected);
            if ($q->where('state','active')->where('current_version',$expected)->update(['state'=>'retired','changed_at'=>$at])!==1) throw new ContextDenied();
            DB::table('dea_commercial_plan_audit')->insert(['code'=>$code,'sequence'=>$expected+1,'action'=>'retire','version'=>$expected,'occurred_at'=>$at]);
        },3);
    }

    public function historicalTerms(Scope $platform,string $code,int $version): array
    {
        $platform->requirePlatform();$this->gate();$this->code($code);
        if ($version<1) throw new ContextDenied();
        return $this->terms($code,$version);
    }

    private function assignment(object $row): array
    {
        $terms=$this->terms($row->code,(int)$row->version);
        if ((int)$row->revision<1 || (int)$row->subscription_revision<1 || $row->assigned_at<$terms['published_at'] || !hash_equals($row->terms_digest,$terms['terms_digest']) || !hash_equals($row->request_digest,$this->digest([$row->tenant_id,$row->request_id,$row->code,(int)$row->version,(int)$row->revision-1,(int)$row->subscription_revision]))) throw new ContextDenied();
        return ['tenant_id'=>$row->tenant_id,'revision'=>(int)$row->revision,'subscription_revision'=>(int)$row->subscription_revision,'request_id'=>$row->request_id,'assigned_at'=>$row->assigned_at,'terms'=>$terms];
    }

    public function assign(Scope $platform,TenantId $tenant,string $request,string $code,int $version,int $expected,int $subscriptionRevision): array
    {
        $platform->requirePlatform();$this->gate();$this->code($code);
        if (!preg_match('/\A[0-9a-f]{8}-[0-9a-f]{4}-[47][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\z/D',$request) || $version<1 || $expected<0 || $expected===PHP_INT_MAX || $subscriptionRevision<1) throw new ContextDenied();
        $fingerprint=$this->digest([$tenant->value,$request,$code,$version,$expected,$subscriptionRevision]);
        return DB::transaction(function () use ($tenant,$request,$code,$version,$expected,$subscriptionRevision,$fingerprint): array {
            $parent=DB::table('dea_tenants')->where('id',$tenant->value)->where('state','active')->lockForUpdate()->first();
            if (!$parent) throw new ContextDenied();
            $sub=DB::table('dea_subscriptions')->where('tenant_id',$tenant->value)->lockForUpdate()->first();
            if (!$sub) throw new ContextDenied();
            $q=DB::table('dea_tenant_plan_assignments')->where('tenant_id',$tenant->value);
            $receipt=(clone $q)->where('request_id',$request)->first();
            if ($receipt) {
                if (!hash_equals($receipt->request_digest,$fingerprint)) throw new ContextDenied();
                return $this->assignment($receipt);
            }
            $at=TenantRows::stamp($this->clock->now());
            $expiry=$sub->state==='trial'?$sub->trial_ends_at:$sub->period_ends_at;
            if ((int)$sub->revision!==$subscriptionRevision || !in_array($sub->state,['trial','active'],true) || !is_string($expiry) || TenantRows::parseTimestamp($expiry)<=$this->clock->now() || $at<$sub->changed_at) throw new ContextDenied();
            $last=(clone $q)->orderByDesc('revision')->lockForUpdate()->first();
            if (($last?(int)$last->revision:0)!==$expected || ($last && $at<$last->assigned_at)) throw new ContextDenied();
            if ($last) $this->assignment($last);
            $plan=DB::table('dea_commercial_plans')->where('code',$code)->lockForUpdate()->first();
            if (!$plan || $plan->code!==$code || $plan->state!=='active' || (int)$plan->current_version!==$version) throw new ContextDenied();
            $terms=$this->terms($code,$version);
            if ($at<$terms['published_at']) throw new ContextDenied();
            $row=['tenant_id'=>$tenant->value,'revision'=>$expected+1,'request_id'=>$request,'code'=>$code,'version'=>$version,'subscription_revision'=>$subscriptionRevision,'assigned_at'=>$at,'terms_digest'=>$terms['terms_digest'],'request_digest'=>$fingerprint];
            DB::table('dea_tenant_plan_assignments')->insert($row);
            return $this->assignment((object)$row);
        },3);
    }

    public function read(Scope $scope,TenantId $tenant,?int $revision=null): ?array
    {
        $scope->requireTenant($tenant);$this->gate();
        if ($revision!==null && $revision<1) throw new ContextDenied();
        return DB::transaction(function () use ($tenant,$revision): ?array {
            if (!DB::table('dea_tenants')->where('id',$tenant->value)->where('state','active')->lockForUpdate()->first()) throw new ContextDenied();
            $q=DB::table('dea_tenant_plan_assignments')->where('tenant_id',$tenant->value);
            if ($revision!==null) $q->where('revision',$revision);
            $row=$q->orderByDesc('revision')->first();
            return $row?$this->assignment($row):null;
        });
    }
}
