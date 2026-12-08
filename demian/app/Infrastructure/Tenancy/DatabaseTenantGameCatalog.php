<?php
declare(strict_types=1);
namespace App\Infrastructure\Tenancy;

use App\Application\Tenancy\ContextDenied;
use App\Application\Tenancy\ResolvedTenant;
use App\Services\Arcade\RunnerReplayVerifier;
use Domain\Shared\Clock;
use Domain\Tenancy\Branding\GameAvailability;
use Domain\Tenancy\Scope;
use Domain\Tenancy\Staff\StaffRole;
use Domain\Tenancy\Subscription\FeatureEntitlement;
use Domain\Tenancy\TenantId;
use Illuminate\Support\Facades\DB;
use SensitiveParameter;

/** Fixture-only availability restriction, never a source of reward or replay authority. */
final readonly class DatabaseTenantGameCatalog
{
    public function __construct(private DatabaseFeatureEntitlements $entitlements,private DatabaseSubscriptions $subscriptions,private DatabaseCommercialPlans $plans,private DatabaseTenantCharacterCatalog $characters,private Clock $clock) {}
    private function gate(): void
    {
        foreach (['fixture_enabled','plans_fixture_enabled','entitlements_fixture_enabled'] as $flag)
            if (config('demian-subscriptions.'.$flag)!==true) throw new ContextDenied();
        if (!app()->environment('testing') || config('dea-game-catalog.fixture_enabled')!==true) throw new ContextDenied();
    }
    private function hash(array $v): string {return hash('sha256',json_encode($v,JSON_THROW_ON_ERROR));}
    private function tenant(TenantId $t): object
    {
        $row=DB::table('dea_tenants')->where('id',$t->value)->where('state','active')->lockForUpdate()->first();
        if (!$row || DB::table('dea_legacy_migrations')->where('tenant_id',$t->value)->exists()) throw new ContextDenied();
        return $row;
    }
    private function games(array $v): array {return (new GameAvailability($v))->games;}
    public function publishPolicy(Scope $platform,string $code,int $version,array $games,bool $rankedDino): array
    {
        $platform->requirePlatform();$this->gate();$games=$this->games($games);
        if ($rankedDino && !in_array('dino-run',$games,true)) throw new ContextDenied();
        return DB::transaction(function() use ($platform,$code,$version,$games,$rankedDino): array {
            $plan=DB::table('dea_commercial_plans')->where('code',$code)->lockForUpdate()->first();
            if (!$plan || $plan->code!==$code || $plan->state!=='active' || (int)$plan->current_version!==$version) throw new ContextDenied();
            $terms=$this->plans->historicalTerms($platform,$code,$version);$at=TenantRows::stamp($this->clock->now());
            if ($at<$terms['published_at'] || DB::table('dea_plan_game_policies')->where('code',$code)->where('version',$version)->exists()) throw new ContextDenied();
            $v=['code'=>$code,'version'=>$version,'terms_digest'=>$terms['terms_digest'],'games'=>$games,'ranked_dino'=>$rankedDino,'published_at'=>$at];
            $row=$v;unset($row['games']);$row['games_json']=json_encode($games,JSON_THROW_ON_ERROR);
            DB::table('dea_plan_game_policies')->insert($row+['digest'=>$this->hash($v)]);
            return $v+['production_authorized'=>false];
        },3);
    }
    private function policy(TenantId $t): array
    {
        $scope=Scope::tenant($t);$sub=$this->subscriptions->read($scope,$t);$assignment=$this->plans->read($scope,$t);$now=$this->clock->now();
        if (!$sub || !$assignment || $sub['effective_state']!=='active' || $assignment['subscription_revision']>$sub['revision'] || TenantRows::parseTimestamp($assignment['assigned_at'])>$now) throw new ContextDenied();
        $terms=$assignment['terms'];$row=DB::table('dea_plan_game_policies')->where('code',$terms['code'])->where('version',$terms['version'])->first();
        if (!$row || !in_array($row->ranked_dino,[0,1,'0','1',false,true],true)) throw new ContextDenied();
        $games=$this->games(json_decode($row->games_json,true,8,JSON_THROW_ON_ERROR));
        $v=['code'=>$row->code,'version'=>(int)$row->version,'terms_digest'=>$row->terms_digest,'games'=>$games,'ranked_dino'=>(bool)$row->ranked_dino,'published_at'=>$row->published_at];
        if ($v['code']!==$terms['code'] || !hash_equals($v['terms_digest'],$terms['terms_digest']) || !hash_equals($row->digest,$this->hash($v)) || TenantRows::parseTimestamp($v['published_at'])>$now ||
            ($v['ranked_dino']&&!in_array('dino-run',$games,true))) throw new ContextDenied();
        return $v+['assignment_revision'=>$assignment['revision'],'digest'=>$row->digest];
    }
    private function history(TenantId $t): array
    {
        $rows=DB::table('dea_game_catalog_versions')->where('tenant_id',$t->value)->orderBy('revision')->limit(1001)->get();
        if ($rows->count()>1000) throw new ContextDenied();
        $h=[0=>['revision'=>0,'games'=>[],'digest'=>null,'occurred_at'=>null]];$last=$h[0];
        foreach ($rows as $r) {
            $v=['tenant_id'=>$r->tenant_id,'revision'=>(int)$r->revision,'assignment_revision'=>(int)$r->assignment_revision,'policy_digest'=>$r->policy_digest,'games'=>$this->games(json_decode($r->games_json,true,8,JSON_THROW_ON_ERROR)),'restored_from'=>$r->restored_from===null?null:(int)$r->restored_from,'actor_membership_id'=>$r->actor_membership_id,'occurred_at'=>$r->occurred_at,'previous_digest'=>$r->previous_digest];
            TenantRows::parseTimestamp($v['occurred_at']);
            if ($v['revision']!==$last['revision']+1 || $v['previous_digest']!==$last['digest'] || !hash_equals($r->digest,$this->hash($v)) ||
                !preg_match('/\A[0-9a-f]{64}\z/D',$v['policy_digest']) || $v['assignment_revision']<1 ||
                ($last['occurred_at']!==null && $v['occurred_at']<$last['occurred_at']) ||
                ($v['restored_from']!==null && (!isset($h[$v['restored_from']]) || $h[$v['restored_from']]['games']!==$v['games']))) throw new ContextDenied();
            $last=$v+['digest'=>$r->digest];$h[$v['revision']]=$last;
        }
        return $h;
    }
    private function write(string $host,#[SensitiveParameter] string $token,int $expected,int $assignment,int $characterRevision,?array $games,?int $target): array
    {
        $this->gate();
        return $this->entitlements->protect($host,$token,FeatureEntitlement::CompetitionManage,function(ResolvedTenant $a) use ($host,$token,$expected,$assignment,$characterRevision,$games,$target): array {
            if ($a->role!==StaffRole::OrganizationOwner || $a->branchId!==null || (int)$this->tenant($a->tenantId)->revision!==$a->tenantRevision) throw new ContextDenied();
            $characters=$this->characters->preview($host,$token);$policy=$this->policy($a->tenantId);$h=$this->history($a->tenantId);$last=end($h);
            if ($characterRevision!==$characters['revision'] || $assignment!==$policy['assignment_revision'] || $expected!==$last['revision'] || $expected<0 || $expected>=1000) throw new ContextDenied();
            if ($target!==null) {
                if ($target<0 || $target>=$expected || !isset($h[$target])) throw new ContextDenied();
                $games=$h[$target]['games'];
            }
            if (array_diff($games,$policy['games'])) throw new ContextDenied();
            $at=TenantRows::stamp($this->clock->now());if ($last['occurred_at']!==null && $at<$last['occurred_at']) throw new ContextDenied();
            $v=['tenant_id'=>$a->tenantId->value,'revision'=>$expected+1,'assignment_revision'=>$assignment,'policy_digest'=>$policy['digest'],'games'=>$games,'restored_from'=>$target,'actor_membership_id'=>$a->membershipId->value,'occurred_at'=>$at,'previous_digest'=>$last['digest']];
            $row=$v;unset($row['games']);$row['games_json']=json_encode($games,JSON_THROW_ON_ERROR);
            DB::table('dea_game_catalog_versions')->insert($row+['digest'=>$this->hash($v)]);
            return ['revision'=>$v['revision'],'games'=>$games,'production_authorized'=>false];
        });
    }
    public function update(string $host,#[SensitiveParameter] string $token,int $expected,int $assignment,int $characterRevision,array $games): array
    {
        return $this->write($host,$token,$expected,$assignment,$characterRevision,$this->games($games),null);
    }
    public function rollback(string $host,#[SensitiveParameter] string $token,int $expected,int $assignment,int $characterRevision,int $target): array
    {
        return $this->write($host,$token,$expected,$assignment,$characterRevision,null,$target);
    }
    /** Must be called within the already authenticated player/staff transaction. No client tenant selector. */
    public function permits(TenantId $t,int $tenantRevision,string $game,bool $ranked): bool
    {
        $this->gate();
        if (DB::transactionLevel()<1) throw new ContextDenied();
        if (!in_array($game,GameAvailability::GAMES,true)) return false;
        try {
            if ((int)$this->tenant($t)->revision!==$tenantRevision) return false;
            $policy=$this->policy($t);$h=$this->history($t);$last=end($h);
            if (!$last['revision'] || $last['assignment_revision']!==$policy['assignment_revision'] || !hash_equals($last['policy_digest'],$policy['digest']) ||
                !in_array($game,$last['games'],true) || !in_array($game,$policy['games'],true)) return false;
            return !$ranked || ($game==='dino-run' && $policy['ranked_dino']);
        } catch (\DomainException|\JsonException|\ValueError|\TypeError|\Domain\Tenancy\TenantConcurrencyConflict) {return false;}
    }
    public function requireNative(array $context,string $game,bool $ranked): void
    {
        if (config('dea-game-catalog.fixture_enabled')!==true) return;
        if (!$this->permits(new TenantId($context['tenant_id']),$context['tenant_revision'],$game,$ranked)) throw new ContextDenied();
    }
    public function requireCompetition(ResolvedTenant $a,string $game,string $rules,\DateTimeImmutable $starts): void
    {
        if (config('dea-game-catalog.fixture_enabled')!==true) return;
        if (!$this->permits($a->tenantId,$a->tenantRevision,$game,true) || $game!=='dino-run' || $rules!==app(RunnerReplayVerifier::class)->versionAt($starts)) throw new ContextDenied();
    }
}
