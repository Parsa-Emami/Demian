<?php
declare(strict_types=1);
namespace App\Infrastructure\Tenancy;

use App\Application\Tenancy\ContextDenied;
use App\Application\Tenancy\ResolvedTenant;
use App\Application\Tenancy\StaffSessionService;
use Domain\Shared\Clock;
use Domain\Tenancy\Scope;
use Domain\Tenancy\Subscription\FeatureEntitlement;
use Domain\Tenancy\Subscription\SubscriptionState;
use Illuminate\Support\Facades\DB;
use SensitiveParameter;

final readonly class DatabaseFeatureEntitlements
{
    private const FIELDS=['reports_read'=>false,'competition_manage'=>false,'staff_invite'=>false];
    public function __construct(private StaffSessionService $sessions,private DatabaseSubscriptions $subscriptions,private DatabaseCommercialPlans $plans,private Clock $clock) {}

    private function gate(): void
    {
        if (!app()->environment('testing') || config('demian-subscriptions.entitlements_fixture_enabled')!==true || config('demian-subscriptions.fixture_enabled')!==true || config('demian-subscriptions.plans_fixture_enabled')!==true) throw new ContextDenied();
    }

    private function flags(array $flags): array
    {
        if (count($flags)!==count(self::FIELDS) || array_diff_key($flags,self::FIELDS)) throw new ContextDenied();
        foreach ($flags as $v) if (!is_bool($v)) throw new ContextDenied();
        return array_replace(self::FIELDS,$flags);
    }

    private function digest(string $code,int $version,string $terms,array $flags): string
    {
        return hash('sha256',json_encode([$code,$version,$terms,$flags],JSON_THROW_ON_ERROR));
    }

    public function publishPolicy(Scope $platform,string $code,int $version,array $flags): array
    {
        $platform->requirePlatform();$this->gate();$flags=$this->flags($flags);
        return DB::transaction(function () use ($platform,$code,$version,$flags): array {
            $plan=DB::table('dea_commercial_plans')->where('code',$code)->lockForUpdate()->first();
            if (!$plan || $plan->code!==$code || $plan->state!=='active' || (int)$plan->current_version!==$version) throw new ContextDenied();
            $terms=$this->plans->historicalTerms($platform,$code,$version);
            $at=TenantRows::stamp($this->clock->now());
            if ($at<$terms['published_at']) throw new ContextDenied();
            $q=DB::table('dea_plan_feature_policies')->where('code',$code)->where('version',$version);
            if ($q->exists()) throw new ContextDenied();
            $record=['code'=>$code,'version'=>$version,'terms_digest'=>$terms['terms_digest'],'policy_digest'=>$this->digest($code,$version,$terms['terms_digest'],$flags),'published_at'=>$at]+$flags;
            DB::table('dea_plan_feature_policies')->insert($record);
            return $record;
        },3);
    }

    private function evaluate(ResolvedTenant $actor,FeatureEntitlement $feature): array
    {
        $at=$this->clock->now();$tenant=$actor->tenantId->value;
        $row=DB::table('dea_tenants')->where('id',$tenant)->where('state','active')->lockForUpdate()->first();
        if (!$row || (int)$row->revision!==$actor->tenantRevision) throw new ContextDenied();
        $d=['tenant_id'=>$tenant,'actor_membership_id'=>$actor->membershipId->value,'feature'=>$feature->value,'allowed'=>false,'reason'=>'subscription_missing','tenant_revision'=>$actor->tenantRevision,'membership_revision'=>$actor->membershipRevision,'subscription_revision'=>null,'assignment_revision'=>null,'plan_code'=>null,'plan_version'=>null,'policy_digest'=>null,'occurred_at'=>TenantRows::stamp($at)];
        try {
            $sub=$this->subscriptions->read($actor->scope(),$actor->tenantId);
            if (!$sub) return $d;
            $d['subscription_revision']=$sub['revision'];
            if (!$feature->permits(SubscriptionState::from($sub['effective_state']),$actor->role,$actor->branchId!==null)) return array_replace($d,['reason'=>'state_or_role_denied']);
            $assignment=$this->plans->read($actor->scope(),$actor->tenantId);
            if (!$assignment) return array_replace($d,['reason'=>'assignment_missing']);
            $d['assignment_revision']=$assignment['revision'];
            $terms=$assignment['terms'];$d['plan_code']=$terms['code'];$d['plan_version']=$terms['version'];
            // Assignment is historical; later subscription revisions may legitimately renew.
            if ($assignment['subscription_revision']>$sub['revision'] || TenantRows::parseTimestamp($assignment['assigned_at'])>$at) return array_replace($d,['reason'=>'assignment_invalid']);
            $policy=DB::table('dea_plan_feature_policies')->where('code',$terms['code'])->where('version',$terms['version'])->first();
            if (!$policy) return array_replace($d,['reason'=>'policy_missing']);
            $flags=[];
            foreach (self::FIELDS as $key=>$default) {
                if (!in_array($policy->$key,[0,1,'0','1',false,true],true)) return array_replace($d,['reason'=>'policy_invalid']);
                $flags[$key]=(bool)$policy->$key;
            }
            $digest=$this->digest($terms['code'],$terms['version'],$terms['terms_digest'],$flags);
            if ($policy->code!==$terms['code'] || !hash_equals($policy->terms_digest,$terms['terms_digest']) || !hash_equals($policy->policy_digest,$digest) || TenantRows::parseTimestamp($policy->published_at)>$at) return array_replace($d,['reason'=>'policy_invalid']);
            $d['policy_digest']=$digest;
            $key=match($feature) {FeatureEntitlement::ReportsRead=>'reports_read',FeatureEntitlement::CompetitionManage=>'competition_manage',FeatureEntitlement::StaffInvite=>'staff_invite'};
            return array_replace($d,['allowed'=>$flags[$key],'reason'=>$flags[$key]?'allowed':'feature_not_granted']);
        } catch (\DomainException|\InvalidArgumentException|\ValueError|\Domain\Tenancy\TenantConcurrencyConflict|\JsonException) {
            return array_replace($d,['allowed'=>false,'reason'=>'integrity_denied']);
        }
    }

    /** No cached allow result. The operation must execute inside this same transaction. */
    public function protect(string $host,#[SensitiveParameter] string $token,FeatureEntitlement $feature,callable $operation): mixed
    {
        $this->gate();
        $result=DB::transaction(function () use ($host,$token,$feature,$operation): array {
            $actor=$this->sessions->authenticate($host,$token);
            $decision=$this->evaluate($actor,$feature);
            DB::table('dea_entitlement_decisions')->insert($decision);
            if (!$decision['allowed']) return ['allowed'=>false,'value'=>null];
            return ['allowed'=>true,'value'=>$operation($actor)];
        },3);
        if (!$result['allowed']) throw new ContextDenied();
        return $result['value'];
    }

    /** Fixed fixture report, not a public route or permission to access arbitrary resources. */
    public function reportSummary(string $host,#[SensitiveParameter] string $token): array
    {
        return $this->protect($host,$token,FeatureEntitlement::ReportsRead,static function (ResolvedTenant $a): array {
            return ['report_count'=>DB::table('dea_report_jobs')->where('tenant_id',$a->tenantId->value)->where('tenant_revision',$a->tenantRevision)->count()];
        });
    }
}
