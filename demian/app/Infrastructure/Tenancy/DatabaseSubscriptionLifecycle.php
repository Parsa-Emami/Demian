<?php
declare(strict_types=1);
namespace App\Infrastructure\Tenancy;

use App\Application\Tenancy\ContextDenied;
use Domain\Shared\Clock;
use Domain\Tenancy\Scope;
use Domain\Tenancy\TenantId;
use Domain\Tenancy\Subscription\CommercialPlanTerms;
use Illuminate\Support\Facades\DB;

/** Trusted fixture orchestration, never evidence of collected money. */
final readonly class DatabaseSubscriptionLifecycle
{
    public const MAX_FAILURES=3;
    public function __construct(private DatabaseSubscriptions $subscriptions,private DatabaseCommercialPlans $plans,private Clock $clock) {}

    private function gate(): void
    {
        if (!app()->environment('testing') || config('demian-subscriptions.lifecycle_fixture_enabled')!==true) throw new ContextDenied();
    }
    private function digest(array $value): string
    {
        return hash('sha256',json_encode($value,JSON_THROW_ON_ERROR));
    }
    private function uuid(string $id): void
    {
        if (!preg_match('/\A[0-9a-f]{8}-[0-9a-f]{4}-[47][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\z/D',$id)) throw new ContextDenied();
    }
    private function lock(TenantId $tenant): void
    {
        if (!DB::table('dea_tenants')->where('id',$tenant->value)->where('state','active')->lockForUpdate()->first() ||
            DB::table('dea_legacy_migrations')->where('tenant_id',$tenant->value)->exists()) throw new ContextDenied();
    }
    private function rows(TenantId $tenant)
    {
        return DB::table('dea_subscription_lifecycle_commands')->where('tenant_id',$tenant->value);
    }
    private function checked(object $row): array
    {
        $data=json_decode($row->result_snapshot,true,32,JSON_THROW_ON_ERROR);
        if (!is_array($data) || !hash_equals($row->result_digest,$this->digest($data)) ||
            ($data['tenant_id']??null)!==$row->tenant_id || ($data['revision']??null)!==(int)$row->revision ||
            ($data['request_id']??null)!==$row->request_id || ($data['action']??null)!==$row->action ||
            ($data['settled']??null)!==false || ($data['production_authorized']??null)!==false ||
            !is_int($data['failures']??null) || $data['failures']<0 || $data['failures']>self::MAX_FAILURES ||
            !is_int($data['cycle']??null) || $data['cycle']<0 || $data['cycle']>120 ||
            !is_bool($data['cancel_at_boundary']??null)) throw new ContextDenied();
        foreach (['occurred_at','period_end','anchor','retry_at'] as $key) if ($data[$key]!==null) TenantRows::parseTimestamp($data[$key]);
        return $data;
    }
    private function current(TenantId $tenant): array
    {
        $scope=Scope::tenant($tenant);
        $sub=$this->subscriptions->read($scope,$tenant);$assignment=$this->plans->read($scope,$tenant);
        if (!$sub || !$assignment || $assignment['subscription_revision']>$sub['revision']) throw new ContextDenied();
        $last=$this->rows($tenant)->orderByDesc('revision')->first();
        $previous=$last?$this->checked($last):null;
        if ($previous && ($previous['subscription_revision']!==$sub['revision'] ||
            $previous['assignment_revision']!==$assignment['revision'] ||
            $previous['period_end']!==($sub['period_ends_at']??$sub['trial_ends_at']))) throw new ContextDenied();
        return [$sub,$assignment,$previous];
    }

    /** Explicit platform fixture commands. No scheduler, debit, provider call or settlement. */
    public function execute(Scope $platform,TenantId $tenant,string $request,string $action,int $expected,int $subscriptionRevision,int $assignmentRevision,?string $planCode=null,?int $planVersion=null): array
    {
        $platform->requirePlatform();$this->gate();$this->uuid($request);
        if ($expected<0 || $expected===PHP_INT_MAX || $subscriptionRevision<1 || $assignmentRevision<1 ||
            !in_array($action,['activate','renew','schedule_cancel','cancel','reconcile','payment_failed'],true) ||
            (($planCode===null)!==($planVersion===null)) || ($planCode!==null && ($action!=='renew'||$planVersion<1))) throw new ContextDenied();
        $fingerprint=$this->digest([$tenant->value,$request,$action,$expected,$subscriptionRevision,$assignmentRevision,$planCode,$planVersion]);
        return DB::transaction(function() use ($platform,$tenant,$request,$action,$expected,$subscriptionRevision,$assignmentRevision,$planCode,$planVersion,$fingerprint): array {
            $this->lock($tenant);$scope=Scope::tenant($tenant);
            $existing=$this->rows($tenant)->where('request_id',$request)->first();
            if ($existing) {
                if (!hash_equals($existing->request_digest,$fingerprint)) throw new ContextDenied();
                return $this->checked($existing);
            }
            [$sub,$assignment,$last]=$this->current($tenant);
            $now=$this->clock->now();$at=TenantRows::stamp($now);
            if (($last['revision']??0)!==$expected || $sub['revision']!==$subscriptionRevision || $assignment['revision']!==$assignmentRevision ||
                $sub['state']==='cancelled' || ($last && $at<$last['occurred_at'])) throw new ContextDenied();
            $end=TenantRows::parseTimestamp($sub['period_ends_at']??$sub['trial_ends_at']);
            $graceEnd=$end->modify('+7 days');
            $cancel=$last['cancel_at_boundary']??false;$failures=$last['failures']??0;$retry=$last['retry_at']??null;
            $anchor=$last['anchor']??null;$cycle=$last['cycle']??0;
            $terms=$assignment['terms'];
            if ($cancel && $now>=$end && !in_array($action,['reconcile','cancel'],true)) throw new ContextDenied();
            if ($action==='schedule_cancel') {
                if ($cancel || $now>=$end || !in_array($sub['effective_state'],['trial','active'],true)) throw new ContextDenied();
                $cancel=true;
            } elseif ($action==='cancel' || ($action==='reconcile' && $cancel && $now>=$end)) {
                $sub=$this->subscriptions->execute($platform,$tenant,$request,'cancel',$subscriptionRevision);
                $cancel=false;$retry=null;
            } elseif ($action==='reconcile') {
                $sub=$this->subscriptions->execute($platform,$tenant,$request,'reconcile',$subscriptionRevision);
                if ($sub['state']==='suspended') $retry=null;
            } elseif ($action==='payment_failed') {
                if ($now<$end || $now>=$graceEnd || !in_array($sub['state'],['active','grace'],true) || $failures>=self::MAX_FAILURES ||
                    ($failures>0 && ($retry===null || $at<$retry))) throw new ContextDenied();
                $sub=$this->subscriptions->execute($platform,$tenant,$request,'reconcile',$subscriptionRevision);
                if ($sub['state']!=='grace') throw new ContextDenied();
                $failures++;
                $next=$now->modify('+24 hours');
                $retry=$failures<self::MAX_FAILURES && $next<$graceEnd?TenantRows::stamp($next):null;
            } else {
                // Activation is a fixture decision; renew only at the exact period boundary or in its original grace window.
                if ($cancel || ($action==='activate' && ($sub['state']!=='trial' || $now>=$end)) ||
                    ($action==='renew' && ($sub['period_ends_at']===null || $now<$end || $now>=$graceEnd || !in_array($sub['state'],['active','grace'],true)))) throw new ContextDenied();
                $target=$terms;
                if ($planCode!==null) {
                    $target=$this->plans->historicalTerms($platform,$planCode,$planVersion);
                    if ($target['currency']!==$terms['currency'] || $target['interval']!==$terms['interval']) throw new ContextDenied();
                }
                $plan=DB::table('dea_commercial_plans')->where('code',$target['code'])->lockForUpdate()->first();
                if (!$plan || $plan->code!==$target['code'] || $plan->state!=='active' ||
                    ($planCode!==null && (int)$plan->current_version!==$target['version'])) throw new ContextDenied();
                $calendar=new CommercialPlanTerms($target['code'],$target['version'],$target['currency'],$target['price_minor'],$target['interval']);
                if ($action==='activate') {$anchor=$at;$cycle=0;}
                elseif ($anchor===null || $cycle>=120) {$anchor=TenantRows::stamp($end);$cycle=0;}
                $anchorDate=TenantRows::parseTimestamp($anchor);
                if ($action==='renew' && $cycle>0 && $calendar->boundary($anchorDate,$cycle)!=$end) throw new ContextDenied();
                $cycle++;
                $nextEnd=$calendar->boundary($anchorDate,$cycle);
                $sub=$this->subscriptions->execute($platform,$tenant,$request,'activate',$subscriptionRevision,$nextEnd);
                if ($planCode!==null) $assignment=$this->plans->assign($platform,$tenant,$request,$planCode,$planVersion,$assignmentRevision,$sub['revision']);
                $failures=0;$retry=null;
            }
            $result=['tenant_id'=>$tenant->value,'request_id'=>$request,'action'=>$action,'revision'=>$expected+1,
                'subscription_revision'=>$sub['revision'],'assignment_revision'=>$assignment['revision'],'state'=>$sub['state'],
                'plan_code'=>$assignment['terms']['code'],'plan_version'=>$assignment['terms']['version'],'currency'=>$assignment['terms']['currency'],
                'period_end'=>$sub['period_ends_at']??$sub['trial_ends_at'],'grace_end'=>$sub['grace_ends_at'],
                'anchor'=>$anchor,'cycle'=>$cycle,'cancel_at_boundary'=>$cancel,'failures'=>$failures,'retry_at'=>$retry,
                'proration_minor'=>0,'settled'=>false,'production_authorized'=>false,'occurred_at'=>$at];
            DB::table('dea_subscription_lifecycle_commands')->insert(['tenant_id'=>$tenant->value,'request_id'=>$request,'revision'=>$expected+1,'action'=>$action,'request_digest'=>$fingerprint,'result_snapshot'=>json_encode($result,JSON_THROW_ON_ERROR),'result_digest'=>$this->digest($result),'occurred_at'=>$at]);
            return $result;
        },3);
    }

    public function read(Scope $scope,TenantId $tenant): ?array
    {
        $scope->requireTenant($tenant);$this->gate();
        return DB::transaction(function() use ($tenant): ?array {
            $this->lock($tenant);[$sub,$assignment,$last]=$this->current($tenant);
            return $last===null?null:$last+['effective_state'=>$sub['effective_state']];
        },3);
    }
}
