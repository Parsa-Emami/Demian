<?php
declare(strict_types=1);
namespace App\Infrastructure\Tenancy;

use App\Application\Tenancy\ContextDenied;
use App\Application\Tenancy\ResolvedTenant;
use Domain\Shared\Clock;
use Domain\Tenancy\Scope;
use Domain\Tenancy\Subscription\CommercialPlanTerms;
use Domain\Tenancy\Subscription\FeatureEntitlement;
use Domain\Tenancy\Subscription\UsagePeriod;
use Domain\Tenancy\TenantId;
use Illuminate\Support\Facades\DB;
use SensitiveParameter;

final readonly class DatabaseUsageMetering
{
    private const MAX_UNITS=10000;
    private const MAX_EVENTS=1000;
    private const MAX_ASSIGNMENTS=120;

    public function __construct(private DatabaseFeatureEntitlements $entitlements,private DatabaseCommercialPlans $plans,private DatabaseSubscriptions $subscriptions,private Clock $clock) {}

    private function gate(): void
    {
        if (!app()->environment('testing') || config('demian-subscriptions.metering_fixture_enabled')!==true || config('demian-subscriptions.entitlements_fixture_enabled')!==true || config('demian-subscriptions.plans_fixture_enabled')!==true || config('demian-subscriptions.fixture_enabled')!==true) throw new ContextDenied();
    }

    private function digest(array $row): string
    {
        return hash('sha256',json_encode([$row['tenant_id'],$row['event_id'],$row['actor_membership_id'],(int)$row['assignment_revision'],(int)$row['subscription_revision'],(int)$row['period_index'],$row['feature'],(int)$row['units'],$row['occurred_at']],JSON_THROW_ON_ERROR));
    }

    private function period(array $assignment,string $at): UsagePeriod
    {
        $t=$assignment['terms'];
        $terms=new CommercialPlanTerms($t['code'],$t['version'],$t['currency'],$t['price_minor'],$t['interval']);
        return UsagePeriod::at($terms,TenantRows::parseTimestamp($assignment['assigned_at']),TenantRows::parseTimestamp($at));
    }

    private function query(array $key): \Illuminate\Database\Query\Builder
    {
        return DB::table('dea_usage_buckets')->where($key);
    }

    private function totals(array $key,object $bucket,array $assignment): array
    {
        $rows=DB::table('dea_usage_events')->where($key)->limit(self::MAX_EVENTS+1)->get();
        if ($rows->count()>self::MAX_EVENTS) throw new ContextDenied();
        $units=0;
        foreach ($rows as $row) {
            $p=$this->period($assignment,$row->occurred_at);
            if (!hash_equals($row->event_digest,$this->digest((array)$row)) || (int)$row->units<1 || (int)$row->units>1000 || (int)$row->subscription_revision<$assignment['subscription_revision'] || $p->index!==(int)$bucket->period_index || TenantRows::stamp($p->startsAt)!==$bucket->starts_at || TenantRows::stamp($p->endsAt)!==$bucket->ends_at) throw new ContextDenied();
            $units+=(int)$row->units;
        }
        if ($units>self::MAX_UNITS || (int)$bucket->units!==$units || (int)$bucket->event_count!==$rows->count()) throw new ContextDenied();
        return ['units'=>$units,'event_count'=>$rows->count()];
    }

    /** Trusted internal event only; no caller-supplied tenant, period, arbitrary label or event time. */
    public function record(string $host,#[SensitiveParameter] string $token,FeatureEntitlement $feature,string $event,int $units): array
    {
        $this->gate();
        if (!preg_match('/\A[0-9a-f]{8}-[0-9a-f]{4}-[47][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\z/D',$event) || $units<1 || $units>1000) throw new ContextDenied();
        return $this->entitlements->protect($host,$token,$feature,function (ResolvedTenant $a) use ($feature,$event,$units): array {
            $tenant=$a->tenantId->value;
            $at=TenantRows::stamp($this->clock->now());
            $sub=$this->subscriptions->read($a->scope(),$a->tenantId);
            $assignment=$this->plans->read($a->scope(),$a->tenantId);
            if (!$sub || !$assignment || $assignment['revision']>self::MAX_ASSIGNMENTS || !in_array($sub['effective_state'],['active','trial','grace'],true)) throw new ContextDenied();
            $old=DB::table('dea_usage_events')->where('tenant_id',$tenant)->where('event_id',$event)->first();
            if ($old) {
                if ($old->actor_membership_id!==$a->membershipId->value || $old->feature!==$feature->value || (int)$old->units!==$units || !hash_equals($old->event_digest,$this->digest((array)$old))) throw new ContextDenied();
                $historical=$this->plans->read($a->scope(),$a->tenantId,(int)$old->assignment_revision);
                if (!$historical || (int)$old->subscription_revision>$sub['revision']) throw new ContextDenied();
                $key=['tenant_id'=>$tenant,'assignment_revision'=>(int)$old->assignment_revision,'period_index'=>(int)$old->period_index,'feature'=>$old->feature];
                $bucket=$this->query($key)->lockForUpdate()->first();
                if (!$bucket) throw new ContextDenied();
                $this->totals($key,$bucket,$historical);
                return $this->receipt((array)$old);
            }
            $period=$this->period($assignment,$at);
            $key=['tenant_id'=>$tenant,'assignment_revision'=>$assignment['revision'],'period_index'=>$period->index,'feature'=>$feature->value];
            $q=$this->query($key);$bucket=(clone $q)->lockForUpdate()->first();
            $start=TenantRows::stamp($period->startsAt);$end=TenantRows::stamp($period->endsAt);
            if (!$bucket) {
                DB::table('dea_usage_buckets')->insert($key+['starts_at'=>$start,'ends_at'=>$end,'units'=>0,'event_count'=>0]);
                $bucket=(clone $q)->lockForUpdate()->first();
            }
            if (!$bucket || $bucket->starts_at!==$start || $bucket->ends_at!==$end) throw new ContextDenied();
            $total=$this->totals($key,$bucket,$assignment);
            if ($total['units']+ $units>self::MAX_UNITS || $total['event_count']>=self::MAX_EVENTS) throw new ContextDenied();
            $row=$key+['event_id'=>$event,'actor_membership_id'=>$a->membershipId->value,'subscription_revision'=>$sub['revision'],'units'=>$units,'occurred_at'=>$at];
            $row['event_digest']=$this->digest($row);
            DB::table('dea_usage_events')->insert($row);
            if ($q->where('units',$total['units'])->where('event_count',$total['event_count'])->update(['units'=>$total['units']+$units,'event_count'=>$total['event_count']+1])!==1) throw new ContextDenied();
            return $this->receipt($row);
        });
    }

    /** Fixed trusted report operation with one unit and accounting in the same transaction. */
    public function meteredReport(string $host,#[SensitiveParameter] string $token,string $event): array
    {
        return DB::transaction(function () use ($host,$token,$event): array {
            $receipt=$this->record($host,$token,FeatureEntitlement::ReportsRead,$event,1);
            return ['usage'=>$receipt,'report'=>$this->entitlements->reportSummary($host,$token)];
        },3);
    }

    private function receipt(array $row): array
    {
        return ['tenant_id'=>$row['tenant_id'],'event_id'=>$row['event_id'],'assignment_revision'=>(int)$row['assignment_revision'],'subscription_revision'=>(int)$row['subscription_revision'],'period_index'=>(int)$row['period_index'],'feature'=>$row['feature'],'units'=>(int)$row['units'],'occurred_at'=>$row['occurred_at']];
    }

    /** Read-only reconciliation; never silently repairs or discards historical usage. */
    public function reconcile(Scope $scope,TenantId $tenant,int $assignmentRevision,int $periodIndex,FeatureEntitlement $feature): array
    {
        $scope->requireTenant($tenant);$this->gate();
        if ($assignmentRevision<1 || $assignmentRevision>self::MAX_ASSIGNMENTS || $periodIndex<1 || $periodIndex>120) throw new ContextDenied();
        return DB::transaction(function () use ($scope,$tenant,$assignmentRevision,$periodIndex,$feature): array {
            if (!DB::table('dea_tenants')->where('id',$tenant->value)->where('state','active')->lockForUpdate()->first()) throw new ContextDenied();
            $assignment=$this->plans->read($scope,$tenant,$assignmentRevision);
            if (!$assignment) throw new ContextDenied();
            $key=['tenant_id'=>$tenant->value,'assignment_revision'=>$assignmentRevision,'period_index'=>$periodIndex,'feature'=>$feature->value];
            $bucket=$this->query($key)->lockForUpdate()->first();
            if (!$bucket) return $key+['units'=>0,'event_count'=>0];
            $p=$this->period($assignment,$bucket->starts_at);
            if ($p->index!==$periodIndex || TenantRows::stamp($p->startsAt)!==$bucket->starts_at || TenantRows::stamp($p->endsAt)!==$bucket->ends_at) throw new ContextDenied();
            return $key+$this->totals($key,$bucket,$assignment);
        },3);
    }
}
