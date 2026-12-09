<?php
declare(strict_types=1);
namespace App\Infrastructure\Tenancy;

use App\Application\Tenancy\ContextDenied;
use Domain\Shared\Clock;
use Domain\Tenancy\Scope;
use Domain\Tenancy\TenantId;
use Domain\Tenancy\Subscription\FeatureEntitlement;
use Domain\Tenancy\Subscription\LedgerPosting;
use Illuminate\Support\Facades\DB;

final readonly class DatabaseBillingLedger
{
    public function __construct(private DatabaseCommercialPlans $plans,private DatabaseUsageMetering $usage,private Clock $clock) {}

    private function gate(): void
    {
        if (!app()->environment('testing') || config('demian-subscriptions.ledger_fixture_enabled')!==true || config('demian-subscriptions.metering_fixture_enabled')!==true || config('demian-subscriptions.plans_fixture_enabled')!==true) throw new ContextDenied();
    }

    private function uuid(string $id): void
    {
        if (!preg_match('/\A[0-9a-f]{8}-[0-9a-f]{4}-[47][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\z/D',$id)) throw new ContextDenied();
    }

    private function hash(array $data): string
    {
        return hash('sha256',json_encode($data,JSON_THROW_ON_ERROR));
    }

    private function policyHash(array $p): string
    {
        return $this->hash([$p['code'],(int)$p['version'],$p['feature'],$p['terms_digest'],$p['currency'],(int)$p['numerator'],(int)$p['denominator'],$p['published_at']]);
    }

    public function publishRate(Scope $platform,string $code,int $version,FeatureEntitlement $feature,int $numerator,int $denominator): array
    {
        $platform->requirePlatform();$this->gate();LedgerPosting::rate(1,$numerator,$denominator);
        return DB::transaction(function () use ($platform,$code,$version,$feature,$numerator,$denominator): array {
            $plan=DB::table('dea_commercial_plans')->where('code',$code)->lockForUpdate()->first();
            if (!$plan || $plan->code!==$code || $plan->state!=='active' || (int)$plan->current_version!==$version) throw new ContextDenied();
            $terms=$this->plans->historicalTerms($platform,$code,$version);
            $at=TenantRows::stamp($this->clock->now());
            if ($at<$terms['published_at']) throw new ContextDenied();
            $key=['code'=>$code,'version'=>$version,'feature'=>$feature->value];
            if (DB::table('dea_usage_rating_policies')->where($key)->exists()) throw new ContextDenied();
            $row=$key+['terms_digest'=>$terms['terms_digest'],'currency'=>$terms['currency'],'numerator'=>$numerator,'denominator'=>$denominator,'published_at'=>$at];
            $row['policy_digest']=$this->policyHash($row);
            DB::table('dea_usage_rating_policies')->insert($row);
            return $row;
        },3);
    }

    private function lockTenant(TenantId $tenant): void
    {
        if (!DB::table('dea_tenants')->where('id',$tenant->value)->where('state','active')->lockForUpdate()->first()) throw new ContextDenied();
    }

    private function source(TenantId $tenant,string $event): array
    {
        $e=DB::table('dea_usage_events')->where('tenant_id',$tenant->value)->where('event_id',$event)->first();
        if (!$e) throw new ContextDenied();
        $scope=Scope::tenant($tenant);$feature=FeatureEntitlement::from($e->feature);
        $this->usage->reconcile($scope,$tenant,(int)$e->assignment_revision,(int)$e->period_index,$feature);
        $assignment=$this->plans->read($scope,$tenant,(int)$e->assignment_revision);
        if (!$assignment) throw new ContextDenied();
        return $this->rateEvent($e,$assignment);
    }

    private function rateEvent(object $e,array $assignment): array
    {
        $feature=FeatureEntitlement::from($e->feature);
        $terms=$assignment['terms'];
        $p=DB::table('dea_usage_rating_policies')->where('code',$terms['code'])->where('version',$terms['version'])->where('feature',$feature->value)->first();
        if (!$p || $p->code!==$terms['code'] || $p->currency!==$terms['currency'] || !hash_equals($p->terms_digest,$terms['terms_digest']) || !hash_equals($p->policy_digest,$this->policyHash((array)$p)) || TenantRows::parseTimestamp($p->published_at)>TenantRows::parseTimestamp($e->occurred_at) || TenantRows::parseTimestamp($e->occurred_at)>$this->clock->now()) throw new ContextDenied();
        return ['currency'=>$p->currency,'amount_minor'=>LedgerPosting::rate((int)$e->units,(int)$p->numerator,(int)$p->denominator),'rating_digest'=>$p->policy_digest,'source_digest'=>$e->event_digest];
    }

    private function journalHash(array $j): string
    {
        return $this->hash([$j['tenant_id'],$j['id'],$j['request_id'],$j['kind'],$j['source_event_id'],$j['reverses_id'],$j['currency'],(int)$j['amount_minor'],$j['rating_digest'],$j['source_digest'],$j['request_digest'],$j['posted_at']]);
    }

    private function checked(object $j): array
    {
        $row=(array)$j;
        if (!hash_equals($j->journal_digest,$this->journalHash($row)) || !in_array($j->kind,['usage_charge','reversal'],true) || (($j->kind==='reversal')!==($j->reverses_id!==null))) throw new ContextDenied();
        $target=$j->kind==='reversal'?$j->reverses_id:$j->source_event_id;
        if ($j->id!==$j->request_id || !hash_equals($j->request_digest,$this->hash([$j->tenant_id,$j->kind,$j->request_id,$target]))) throw new ContextDenied();
        $expected=(new LedgerPosting($j->currency,(int)$j->amount_minor,$j->kind==='reversal'))->lines();
        $lines=DB::table('dea_ledger_lines')->where('tenant_id',$j->tenant_id)->where('journal_id',$j->id)->orderBy('line_no')->limit(3)->get();
        if ($lines->count()!==2) throw new ContextDenied();
        foreach ($lines as $i=>$line) {
            $actual=['line_no'=>(int)$line->line_no,'account'=>$line->account,'side'=>$line->side,'amount_minor'=>(int)$line->amount_minor,'currency'=>$line->currency];
            if ($actual!==$expected[$i]) throw new ContextDenied();
        }
        $row['amount_minor']=(int)$row['amount_minor'];
        ksort($row);
        if ($j->kind==='reversal') {
            $original=DB::table('dea_ledger_journals')->where('tenant_id',$j->tenant_id)->where('id',$j->reverses_id)->first();
            if (!$original || $original->kind!=='usage_charge' || $original->source_event_id!==$j->source_event_id || $original->currency!==$j->currency || (int)$original->amount_minor!==(int)$j->amount_minor || $original->rating_digest!==$j->rating_digest || $original->source_digest!==$j->source_digest || $original->posted_at>$j->posted_at) throw new ContextDenied();
            $this->checked($original);
        }
        return $row+['lines'=>$expected];
    }

    private function write(TenantId $tenant,string $request,string $kind,string $event,?string $reverses,array $terms,string $fingerprint): array
    {
        $row=['tenant_id'=>$tenant->value,'id'=>$request,'request_id'=>$request,'kind'=>$kind,'source_event_id'=>$event,'reverses_id'=>$reverses]+$terms+['request_digest'=>$fingerprint,'posted_at'=>TenantRows::stamp($this->clock->now())];
        $row['journal_digest']=$this->journalHash($row);
        DB::table('dea_ledger_journals')->insert($row);
        foreach ((new LedgerPosting($terms['currency'],$terms['amount_minor'],$kind==='reversal'))->lines() as $line) DB::table('dea_ledger_lines')->insert(['tenant_id'=>$tenant->value,'journal_id'=>$request]+$line);
        return $this->checked((object)$row);
    }

    private function verifyRatedSource(TenantId $tenant,array $journal): void
    {
        $expected=$this->source($tenant,$journal['source_event_id']);
        foreach ($expected as $key=>$value) if ($journal[$key]!==$value) throw new ContextDenied();
    }

    private function replay(TenantId $tenant,string $request,string $fingerprint): ?array
    {
        $old=DB::table('dea_ledger_journals')->where('tenant_id',$tenant->value)->where('request_id',$request)->first();
        if (!$old) return null;
        if (!hash_equals($old->request_digest,$fingerprint)) throw new ContextDenied();
        $record=$this->checked($old);
        $this->verifyRatedSource($tenant,$record);
        return $record;
    }

    public function postUsage(Scope $platform,TenantId $tenant,string $request,string $event): array
    {
        $platform->requirePlatform();$this->gate();$this->uuid($request);$this->uuid($event);
        $fingerprint=$this->hash([$tenant->value,'usage_charge',$request,$event]);
        return DB::transaction(function () use ($tenant,$request,$event,$fingerprint): array {
            $this->lockTenant($tenant);
            $old=$this->replay($tenant,$request,$fingerprint);
            if ($old) return $old;
            if (DB::table('dea_ledger_journals')->where('tenant_id',$tenant->value)->where('source_event_id',$event)->where('kind','usage_charge')->exists()) throw new ContextDenied();
            return $this->write($tenant,$request,'usage_charge',$event,null,$this->source($tenant,$event),$fingerprint);
        },3);
    }

    public function reverse(Scope $platform,TenantId $tenant,string $request,string $original): array
    {
        $platform->requirePlatform();$this->gate();$this->uuid($request);$this->uuid($original);
        $fingerprint=$this->hash([$tenant->value,'reversal',$request,$original]);
        return DB::transaction(function () use ($tenant,$request,$original,$fingerprint): array {
            $this->lockTenant($tenant);
            $old=$this->replay($tenant,$request,$fingerprint);
            if ($old) return $old;
            $j=DB::table('dea_ledger_journals')->where('tenant_id',$tenant->value)->where('id',$original)->first();
            if (!$j || $j->kind!=='usage_charge' || TenantRows::parseTimestamp($j->posted_at)>$this->clock->now() || DB::table('dea_ledger_journals')->where('tenant_id',$tenant->value)->where('reverses_id',$original)->exists()) throw new ContextDenied();
            $this->verifyRatedSource($tenant,$this->checked($j));
            $terms=['currency'=>$j->currency,'amount_minor'=>(int)$j->amount_minor,'rating_digest'=>$j->rating_digest,'source_digest'=>$j->source_digest];
            return $this->write($tenant,$request,'reversal',$j->source_event_id,$original,$terms,$fingerprint);
        },3);
    }

    public function read(Scope $scope,TenantId $tenant,string $id): ?array
    {
        $scope->requireTenant($tenant);$this->gate();$this->uuid($id);
        return DB::transaction(function () use ($tenant,$id): ?array {
            $this->lockTenant($tenant);
            $j=DB::table('dea_ledger_journals')->where('tenant_id',$tenant->value)->where('id',$id)->first();
            return $j?$this->checked($j):null;
        },3);
    }

    /** Bounded reconciliation of one usage bucket, separately by its pinned currency. */
    public function reconcile(Scope $scope,TenantId $tenant,int $assignment,int $period,FeatureEntitlement $feature): array
    {
        $scope->requireTenant($tenant);$this->gate();
        return DB::transaction(function () use ($scope,$tenant,$assignment,$period,$feature): array {
            $this->lockTenant($tenant);
            $totals=$this->usage->reconcile($scope,$tenant,$assignment,$period,$feature);
            $a=$this->plans->read($scope,$tenant,$assignment);
            if (!$a) throw new ContextDenied();
            $currency=$a['terms']['currency'];$gross=0;$reversed=0;$posted=0;$unposted=0;
            $events=DB::table('dea_usage_events')->where(['tenant_id'=>$tenant->value,'assignment_revision'=>$assignment,'period_index'=>$period,'feature'=>$feature->value])->limit(1001)->get();
            if ($events->count()!==$totals['event_count']) throw new ContextDenied();
            foreach ($events as $e) {
                $j=DB::table('dea_ledger_journals')->where('tenant_id',$tenant->value)->where('source_event_id',$e->event_id)->where('kind','usage_charge')->first();
                if (!$j) {$unposted++;continue;}
                $record=$this->checked($j);$expected=$this->rateEvent($e,$a);
                foreach ($expected as $k=>$v) if ($record[$k]!==$v) throw new ContextDenied();
                if ($record['currency']!==$currency) throw new ContextDenied();
                $gross+=$record['amount_minor'];$posted++;
                $rev=DB::table('dea_ledger_journals')->where('tenant_id',$tenant->value)->where('reverses_id',$j->id)->first();
                if ($rev) {
                    $r=$this->checked($rev);
                    if ($r['kind']!=='reversal' || $r['source_event_id']!==$j->source_event_id || $r['currency']!==$currency || $r['amount_minor']!==$record['amount_minor'] || $r['source_digest']!==$record['source_digest'] || $r['rating_digest']!==$record['rating_digest']) throw new ContextDenied();
                    $reversed+=$r['amount_minor'];
                }
            }
            return $totals+['currency'=>$currency,'posted_events'=>$posted,'unposted_events'=>$unposted,'gross_minor'=>$gross,'reversed_minor'=>$reversed,'net_minor'=>$gross-$reversed];
        },3);
    }
}
