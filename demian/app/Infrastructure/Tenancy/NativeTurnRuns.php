<?php
declare(strict_types=1);
namespace App\Infrastructure\Tenancy;

use App\Application\Tenancy\ContextDenied;
use Domain\Tenancy\Analytics\EventType;
use App\Services\Arcade\ReplayTimeGuard;
use Domain\Shared\Clock;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

final readonly class NativeTurnRuns
{
    public function __construct(private Clock $clock,private NativeTurnRules $rules) {}
    private function gate(): void
    {
        if (!app()->environment('testing') || config('dea-native-turn.fixture_enabled')!==true || config('dea-native-plane.fixture_enabled')!==true || !LegacyHostBoundary::enabled() || DB::transactionLevel()<1) throw new ContextDenied();
    }
    private function encode(mixed $v): string {return json_encode($v,JSON_THROW_ON_ERROR|JSON_PRESERVE_ZERO_FRACTION|JSON_UNESCAPED_SLASHES);}
    private function digest(mixed $v): string {return hash('sha256',$this->encode($v));}
    private function fingerprint(object $r): string
    {
        return $this->digest([$r->tenant_id,$r->id,$r->membership_id,$r->request_id,(int)$r->tenant_revision,(int)$r->identity_revision,$r->game_id,(bool)$r->gameplay,$r->rules_version,$r->proof_kind,$r->rules_digest,(int)$r->seed,$r->started_at,$r->expires_at]);
    }
    private function query(array $c): \Illuminate\Database\Query\Builder
    {
        return DB::table('dea_native_turn_runs')->where(['tenant_id'=>$c['tenant_id'],'membership_id'=>$c['membership_id']]);
    }
    private function descriptor(array $c,object $r): array
    {
        if ((int)$r->tenant_revision!==$c['tenant_revision'] || (int)$r->identity_revision!==$c['identity_revision'] || !hash_equals($r->start_digest,$this->fingerprint($r))) throw new ContextDenied();
        $d=$this->rules->describe($r->game_id,(bool)$r->gameplay,TenantRows::parseTimestamp($r->started_at));
        if ($d['rules_version']!==$r->rules_version || $d['proof_kind']!==$r->proof_kind || !hash_equals($r->rules_digest,$this->rules->digest($d))) throw new ContextDenied();
        return $d;
    }
    private function publicStart(object $r,array $d): array
    {
        $out=['run_id'=>$r->id,'game_id'=>$r->game_id,'seed'=>(int)$r->seed,'rules_version'=>$r->rules_version,'proof_kind'=>$r->proof_kind,'content_week'=>$d['content_week'],'expires_at'=>$r->expires_at,'scope'=>$d['scope'],'reward_eligible'=>false,'production_authorized'=>false];
        if ($d['scope']==='route-trial') $out['goals']=app(\App\Services\Arcade\CafeRouteReplayVerifier::class)->goals($r->game_id,(int)$r->seed,$d['content_week']);
        return $out;
    }
    public function catalog(): array
    {
        $this->gate();$out=[];
        foreach (NativeTurnRules::GAMES as $game) {
            $out[]=$this->rules->describe($game,false,$this->clock->now());
            if (in_array($game,['after-hours','cafe-rush'],true)) $out[]=$this->rules->describe($game,true,$this->clock->now());
        }
        return ['contracts'=>$out,'reward_eligible'=>false,'production_authorized'=>false];
    }
    public function start(array $c,string $game,bool $gameplay,string $request): array
    {
        $this->gate();app(DatabaseTenantGameCatalog::class)->requireNative($c,$game,false);$now=$this->clock->now();$at=TenantRows::stamp($now);
        $q=$this->query($c);
        $old=(clone $q)->where('request_id',$request)->lockForUpdate()->first();
        if ($old) {
            $d=$this->descriptor($c,$old);
            if ($old->game_id!==$game || (bool)$old->gameplay!==$gameplay || $old->state!=='started' || $old->expires_at<=$at) throw new ContextDenied();
            return $this->publicStart($old,$d);
        }
        $d=$this->rules->describe($game,$gameplay,$now);
        if ((clone $q)->where('started_at','>=',TenantRows::stamp($now->modify('-10 minutes')))->count()>=10 || (clone $q)->where('state','started')->where('expires_at','>',$at)->exists()) throw new ContextDenied();
        // Bound stored evidence per member in this disposable rehearsal.
        if ((clone $q)->count()>=100) throw new ContextDenied();
        $row=['tenant_id'=>$c['tenant_id'],'id'=>(string)Str::uuid(),'membership_id'=>$c['membership_id'],'request_id'=>$request,'tenant_revision'=>$c['tenant_revision'],'identity_revision'=>$c['identity_revision'],'game_id'=>$game,'gameplay'=>$gameplay,'rules_version'=>$d['rules_version'],'proof_kind'=>$d['proof_kind'],'rules_digest'=>$this->rules->digest($d),'seed'=>$this->rules->seed($d,$now),'started_at'=>$at,'expires_at'=>TenantRows::stamp($now->modify('+'.(int)ceil($d['max_ticks']/60+300).' seconds')),'state'=>'started'];
        $row['start_digest']=$this->fingerprint((object)$row);
        DB::table('dea_native_turn_runs')->insert($row);
        app(DatabaseAnalyticsEvents::class)->capture($c['tenant_id'],$c['tenant_revision'],EventType::PracticeRunStarted,$row['id'],['game'=>$game],$c['membership_id']);
        return $this->publicStart((object)$row,$d);
    }
    public function complete(array $c,string $run,int $ticks,string $kind,array $proof): array
    {
        $this->gate();
        $q=$this->query($c)->where('id',$run);$r=(clone $q)->lockForUpdate()->first();
        if (!$r) throw new ContextDenied();
        $d=$this->descriptor($c,$r);
        if ($kind!==$r->proof_kind || $ticks<1 || $ticks>$d['max_ticks']) throw new ContextDenied();
        $canonical=$this->rules->canonical($d,$proof);$json=$this->encode($canonical);
        $hash=$this->digest([$r->start_digest,$ticks,$kind,$canonical]);
        $now=$this->clock->now();$started=TenantRows::parseTimestamp($r->started_at);
        if ($now<$started || !in_array($r->state,['started','verified'],true)) throw new ContextDenied();
        if ($r->state==='started') {
            if ($now>=TenantRows::parseTimestamp($r->expires_at) || $r->score!==null || $r->ticks!==null || $r->passed!==null || $r->proof_json!==null || $r->replay_digest!==null || $r->completed_at!==null) throw new ContextDenied();
            $completed=$now;
        } else {
            if (!is_string($r->completed_at) || $r->completed_at<$r->started_at || $r->completed_at>=$r->expires_at || TenantRows::parseTimestamp($r->completed_at)>$now || $r->proof_json!==$json || !is_string($r->replay_digest) || !hash_equals($r->replay_digest,$hash)) throw new ContextDenied();
            $completed=TenantRows::parseTimestamp($r->completed_at);
        }
        ReplayTimeGuard::assertAllowed($ticks,$started,$completed);
        $actual=$this->rules->verify($d,(int)$r->seed,$ticks,$canonical);
        if ($r->state==='started') {
            if ($q->where('state','started')->update(['state'=>'verified','score'=>$actual['score'],'ticks'=>$ticks,'passed'=>$actual['passed'],'completed_at'=>TenantRows::stamp($now),'replay_digest'=>$hash,'proof_json'=>$json])!==1) throw new ContextDenied();
            app(DatabaseAnalyticsEvents::class)->capture($c['tenant_id'],$c['tenant_revision'],EventType::PracticeRunVerified,$run,['game'=>$r->game_id],$c['membership_id']);
        } elseif ((int)$r->score!==$actual['score'] || (int)$r->ticks!==$ticks || (int)$r->passed!==$actual['passed']) throw new ContextDenied();
        return ['run_id'=>$run,'game_id'=>$r->game_id,'rules_version'=>$r->rules_version,'status'=>'verified','score'=>$actual['score'],'ticks'=>$ticks,'passed'=>$actual['passed'],'verification'=>'server-replay','scope'=>$d['scope'],'reward_eligible'=>false,'production_authorized'=>false];
    }
}
