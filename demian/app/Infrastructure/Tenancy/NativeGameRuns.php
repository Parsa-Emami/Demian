<?php
declare(strict_types=1);
namespace App\Infrastructure\Tenancy;

use App\Application\Tenancy\ContextDenied;
use Domain\Tenancy\Analytics\EventType;
use App\Services\Arcade\RunnerReplayVerifier;
use App\Services\Arcade\ReplayTimeGuard;
use Domain\Arcade\WeeklyContent;
use Domain\Shared\Clock;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

final readonly class NativeGameRuns
{
    public function __construct(private Clock $clock,private RunnerReplayVerifier $verifier) {}
    private function hash(array $value): string
    {
        return hash('sha256',json_encode($value,JSON_THROW_ON_ERROR));
    }
    public function rulesDigest(): string
    {
        return $this->hash([$this->verifier->rules(),config('demian-arcade.weekly_content_at')]);
    }
    public function startDigest(object $r): string
    {
        return $this->hash([$r->tenant_id,$r->id,$r->membership_id,$r->competition_id,$r->request_id,(int)$r->tenant_revision,(int)$r->identity_revision,$r->rules_version,$r->rules_digest,$r->character,(int)$r->seed,(int)$r->width,$r->started_at,$r->expires_at]);
    }
    private function current(array $c,string $competition): object
    {
        if (!app()->environment('testing') || config('dea-native-plane.fixture_enabled')!==true || DB::transactionLevel()<1) throw new ContextDenied();
        $row=DB::table('dea_competitions')->where('tenant_id',$c['tenant_id'])->where('id',$competition)->where('tenant_revision',$c['tenant_revision'])->lockForUpdate()->first();
        if (!$row || $row->state!=='open' || $row->game_id!=='dino-run' || $row->clock_version!=='utc-window-v1' || $row->clock_terms!==null || $row->clock_digest!==null) throw new ContextDenied();
        return $row;
    }
    private function startResult(object $row): array
    {
        return ['run_id'=>$row->id,'seed'=>(int)$row->seed,'track_width'=>(int)$row->width,'rules_version'=>$row->rules_version,'content_week'=>$row->rules_version===WeeklyContent::version('dino-run')?WeeklyContent::index(TenantRows::parseTimestamp($row->started_at)):null,'expires_at'=>$row->expires_at];
    }
    /** Internal only: caller must hold the authenticated tenant transaction. */
    public function start(array $c,string $competition,string $request,string $character,int $width): array
    {
        $calendar=$this->current($c,$competition);
        app(DatabaseTenantGameCatalog::class)->requireNative($c,'dino-run',true);
        $now=$this->clock->now();$at=TenantRows::stamp($now);$rules=$this->verifier->rules();
        if ($width<420 || $width>2560 || !in_array($character,config('demian-arcade.characters',[]),true) || $at<$calendar->starts_at || $at>=$calendar->ends_at || $calendar->rules_version!==$this->verifier->versionAt($now)) throw new ContextDenied();
        $key=['tenant_id'=>$c['tenant_id'],'competition_id'=>$competition];
        if (DB::table('dea_competition_scores')->where($key)->exists() || DB::table('dea_competition_reservations')->where($key)->exists() || (int)$calendar->reserved_minor!==0) throw new ContextDenied();
        if (!DB::table('dea_native_calendars')->where($key)->exists()) DB::table('dea_native_calendars')->insert($key+['claimed_at'=>$at]);
        $q=DB::table('dea_native_runs')->where('tenant_id',$c['tenant_id'])->where('membership_id',$c['membership_id']);
        $old=(clone $q)->where('request_id',$request)->lockForUpdate()->first();
        if ($old) {
            if ($old->competition_id!==$competition || $old->character!==$character || (int)$old->width!==$width || (int)$old->tenant_revision!==$c['tenant_revision'] || (int)$old->identity_revision!==$c['identity_revision'] || $old->state!=='started' || $old->expires_at<=$at || !hash_equals($old->start_digest,$this->startDigest($old)) || !hash_equals($old->rules_digest,$this->rulesDigest())) throw new ContextDenied();
            return $this->startResult($old);
        }
        if (DB::table('dea_native_runs')->where($key)->count()>=100) throw new ContextDenied();
        if ((clone $q)->where('started_at','>=',TenantRows::stamp($now->modify('-10 minutes')))->count()>=10 || (clone $q)->where('state','started')->where('expires_at','>',$at)->exists()) throw new ContextDenied();
        $expiry=$now->modify('+'.(int)ceil($rules['maxTicks']/$rules['tickRate']+300).' seconds');
        $end=TenantRows::parseTimestamp($calendar->ends_at);
        if ($expiry>$end) $expiry=$end;
        $row=['tenant_id'=>$c['tenant_id'],'id'=>(string)Str::uuid(),'membership_id'=>$c['membership_id'],'competition_id'=>$competition,'request_id'=>$request,'tenant_revision'=>$c['tenant_revision'],'identity_revision'=>$c['identity_revision'],'rules_version'=>$calendar->rules_version,'rules_digest'=>$this->rulesDigest(),'character'=>$character,'seed'=>random_int(1,4294967295),'width'=>$width,'started_at'=>$at,'expires_at'=>TenantRows::stamp($expiry),'state'=>'started'];
        $row['start_digest']=$this->startDigest((object)$row);
        DB::table('dea_native_runs')->insert($row);
        app(DatabaseAnalyticsEvents::class)->capture($c['tenant_id'],$c['tenant_revision'],EventType::RankedRunStarted,$row['id'],['game'=>'dino-run'],$c['membership_id']);
        return $this->startResult((object)$row);
    }
    public function complete(array $c,string $run,int $ticks,array $transitions): array
    {
        $q=DB::table('dea_native_runs')->where('tenant_id',$c['tenant_id'])->where('membership_id',$c['membership_id'])->where('id',$run);
        $r=(clone $q)->lockForUpdate()->first();
        if (!$r || (int)$r->tenant_revision!==$c['tenant_revision'] || (int)$r->identity_revision!==$c['identity_revision'] || !hash_equals($r->start_digest,$this->startDigest($r))) throw new ContextDenied();
        $calendar=$this->current($c,$r->competition_id);
        $started=TenantRows::parseTimestamp($r->started_at);$now=$this->clock->now();
        $rules=$this->verifier->rules();
        if ($ticks<1 || $ticks>$rules['maxTicks'] || count($transitions)>$rules['maxTransitions'] || $r->rules_version!==$calendar->rules_version || $r->rules_version!==$this->verifier->versionAt($started) || !hash_equals($r->rules_digest,$this->rulesDigest()) || $r->started_at<$calendar->starts_at || $r->started_at>=$calendar->ends_at || $now<$started) throw new ContextDenied();
        // Canonicalize input keys, preserving order of transitions.
        if (!array_is_list($transitions)) throw new ContextDenied();
        $canonical=[];
        foreach ($transitions as $t) {
            if (!is_array($t) || count($t)!==2 || !isset($t['tick'],$t['mask']) || !is_int($t['tick']) || !is_int($t['mask'])) throw new ContextDenied();
            $canonical[]=['tick'=>$t['tick'],'mask'=>$t['mask']];
        }
        $digest=$this->hash([$r->start_digest,$ticks,$canonical]);
        $week=$r->rules_version===WeeklyContent::version('dino-run')?WeeklyContent::index($started):null;
        if ($r->state==='started' && $now>=TenantRows::parseTimestamp($r->expires_at)) throw new ContextDenied();
        ReplayTimeGuard::assertAllowed($ticks,$started,$r->state==='verified'?TenantRows::parseTimestamp($r->completed_at):$now);
        $result=$this->verifier->verify((int)$r->seed,(int)$r->width,$ticks,$canonical,$week,$r->character);
        if ($r->state==='verified') {
            $proof=DB::table('dea_native_replays')->where('tenant_id',$c['tenant_id'])->where('run_id',$run)->first();
            $saved=$proof?json_decode($proof->transitions,true,32,JSON_THROW_ON_ERROR):null;
            if (!is_array($saved) || count($saved)!==count($canonical)) throw new ContextDenied();
            foreach ($saved as $i=>$t) if (!is_array($t) || count($t)!==2 || ($t['tick']??null)!==$canonical[$i]['tick'] || ($t['mask']??null)!==$canonical[$i]['mask']) throw new ContextDenied();
            if (!hash_equals($digest,$r->replay_digest) || !hash_equals($digest,$proof->digest) || (int)$r->score!==$result['score'] || (int)$r->ticks!==$ticks || (int)$r->passed!==$result['passed']) throw new ContextDenied();
        } elseif ($r->state==='started') {
            DB::table('dea_native_replays')->insert(['tenant_id'=>$c['tenant_id'],'run_id'=>$run,'transitions'=>json_encode($canonical,JSON_THROW_ON_ERROR),'digest'=>$digest]);
            if ($q->where('state','started')->update(['state'=>'verified','score'=>$result['score'],'ticks'=>$ticks,'passed'=>$result['passed'],'completed_at'=>TenantRows::stamp($now),'replay_digest'=>$digest])!==1) throw new ContextDenied();
            app(DatabaseAnalyticsEvents::class)->capture($c['tenant_id'],$c['tenant_revision'],EventType::RankedRunVerified,$run,['game'=>'dino-run'],$c['membership_id']);
        } else throw new ContextDenied();
        return ['run_id'=>$run,'status'=>'verified','score'=>$result['score'],'ticks'=>$ticks,'passed'=>$result['passed']];
    }
}
