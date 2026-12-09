<?php
declare(strict_types=1);
namespace App\Infrastructure\Tenancy;

use App\Application\Tenancy\ContextDenied;
use DateTimeImmutable;
use Domain\Shared\Clock;
use Domain\Tenancy\Scope;
use Domain\Tenancy\Subscription\Subscription;
use Domain\Tenancy\Subscription\SubscriptionState;
use Domain\Tenancy\TenantId;
use Illuminate\Support\Facades\DB;

final readonly class DatabaseSubscriptions
{
    public function __construct(private Clock $clock) {}

    private function guard(Scope $platform): void
    {
        $platform->requirePlatform();
        if (!app()->environment('testing') || config('demian-subscriptions.fixture_enabled')!==true) throw new ContextDenied();
    }

    private function snapshot(Subscription $s): array
    {
        return ['tenant_id'=>$s->tenantId->value,'state'=>$s->state->value,'revision'=>$s->revision,'created_at'=>TenantRows::stamp($s->createdAt),'changed_at'=>TenantRows::stamp($s->changedAt),'trial_ends_at'=>TenantRows::stamp($s->trialEndsAt),'period_ends_at'=>$s->periodEndsAt===null?null:TenantRows::stamp($s->periodEndsAt),'grace_ends_at'=>$s->graceEndsAt===null?null:TenantRows::stamp($s->graceEndsAt)];
    }

    private function restore(object $r): Subscription
    {
        return Subscription::restore(new TenantId($r->tenant_id),SubscriptionState::from($r->state),(int)$r->revision,TenantRows::parseTimestamp($r->created_at),TenantRows::parseTimestamp($r->changed_at),TenantRows::parseTimestamp($r->trial_ends_at),$r->period_ends_at===null?null:TenantRows::parseTimestamp($r->period_ends_at),$r->grace_ends_at===null?null:TenantRows::parseTimestamp($r->grace_ends_at));
    }

    private function digest(array $data): string
    {
        ksort($data);
        return hash('sha256',json_encode($data,JSON_THROW_ON_ERROR));
    }

    /** The current projection must match the latest revision-producing command receipt. */
    private function validatedCurrent(object $row): Subscription
    {
        $state=$this->restore($row);
        $receipt=DB::table('dea_subscription_commands')->where('tenant_id',$row->tenant_id)
            ->orderByDesc('result_revision')->orderBy('expected_revision')->orderBy('request_id')->first();
        if (!$receipt || (int)$receipt->result_revision!==$state->revision || (int)$receipt->expected_revision!==$state->revision-1) throw new ContextDenied();
        $saved=json_decode($receipt->result_snapshot,true,32,JSON_THROW_ON_ERROR);
        if (!is_array($saved) || !hash_equals($receipt->result_digest,$this->digest($saved)) || !hash_equals($receipt->result_digest,$this->digest($this->snapshot($state)))) throw new ContextDenied();
        return $state;
    }

    public function read(Scope $scope,TenantId $tenant): ?array
    {
        $scope->requireTenant($tenant);
        if (!app()->environment('testing') || config('demian-subscriptions.fixture_enabled')!==true) throw new ContextDenied();
        return DB::transaction(function () use ($tenant): ?array {
            $parent=DB::table('dea_tenants')->where('id',$tenant->value)->where('state','active')->lockForUpdate()->first();
            if (!$parent) throw new ContextDenied();
            $r=DB::table('dea_subscriptions')->where('tenant_id',$tenant->value)->first();
            if (!$r) return null;
            $s=$this->validatedCurrent($r);
            return $this->snapshot($s)+['effective_state'=>$s->effectiveState($this->clock->now())->value];
        });
    }

    /** Trusted fixture-only platform command. No HTTP, payment or entitlement authority. */
    public function execute(Scope $platform,TenantId $tenant,string $request,string $action,int $expected,?DateTimeImmutable $periodEnd=null): array
    {
        $this->guard($platform);
        if (!preg_match('/\A[0-9a-f]{8}-[0-9a-f]{4}-[47][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\z/D',$request) || $expected<0 || !in_array($action,['start_trial','activate','reconcile','suspend','cancel'],true) || (($action==='activate')!==($periodEnd!==null))) throw new ContextDenied();
        $fingerprint=$this->digest([$tenant->value,$request,$action,$expected,$periodEnd===null?null:TenantRows::stamp($periodEnd)]);
        return DB::transaction(function () use ($tenant,$request,$action,$expected,$periodEnd,$fingerprint): array {
            $parent=DB::table('dea_tenants')->where('id',$tenant->value)->where('state','active')->lockForUpdate()->first();
            if (!$parent) throw new ContextDenied();
            $q=DB::table('dea_subscriptions')->where('tenant_id',$tenant->value);
            $row=(clone $q)->lockForUpdate()->first();
            $current=$row?$this->validatedCurrent($row):null;
            $receipt=DB::table('dea_subscription_commands')->where('tenant_id',$tenant->value)->where('request_id',$request)->first();
            if ($receipt) {
                if (!$row || !hash_equals($receipt->request_digest,$fingerprint) || $receipt->action!==$action || (int)$receipt->expected_revision!==$expected || (int)$receipt->result_revision>(int)$row->revision) throw new ContextDenied();
                $result=json_decode($receipt->result_snapshot,true,32,JSON_THROW_ON_ERROR);
                if (!is_array($result) || ($result['tenant_id']??null)!==$tenant->value || ($result['revision']??null)!==(int)$receipt->result_revision || !hash_equals($receipt->result_digest,$this->digest($result))) throw new ContextDenied();
                $canonical=$this->snapshot($this->restore((object)$result));
                if (!hash_equals($receipt->result_digest,$this->digest($canonical))) throw new ContextDenied();
                return $canonical;
            }
            $scope=Scope::tenant($tenant);$at=$this->clock->now();
            if (!$row) {
                if ($action!=='start_trial' || $expected!==0) throw new ContextDenied();
                $s=Subscription::trial($scope,$tenant,$at);
                $result=$this->snapshot($s);
                DB::table('dea_subscriptions')->insert($result);
            } else {
                $old=$current;
                if ($old->revision!==$expected || $action==='start_trial') throw new ContextDenied();
                $s=match($action) {
                    'activate'=>$old->activate($scope,$at,$periodEnd),
                    'reconcile'=>$old->reconcile($scope,$at),
                    'suspend'=>$old->suspend($scope,$at),
                    'cancel'=>$old->cancel($scope,$at),
                };
                $result=$this->snapshot($s);
                if ($s!==$old && $q->where('revision',$expected)->update(array_diff_key($result,['tenant_id'=>true]))!==1) throw new ContextDenied();
            }
            DB::table('dea_subscription_commands')->insert(['tenant_id'=>$tenant->value,'request_id'=>$request,'action'=>$action,'request_digest'=>$fingerprint,'expected_revision'=>$expected,'result_revision'=>$s->revision,'result_snapshot'=>json_encode($result,JSON_THROW_ON_ERROR),'result_digest'=>$this->digest($result),'occurred_at'=>TenantRows::stamp($at)]);
            return $result;
        },3);
    }
}
