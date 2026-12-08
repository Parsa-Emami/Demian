<?php
declare(strict_types=1);
namespace App\Infrastructure\Tenancy;

use App\Application\Tenancy\ContextDenied;
use Domain\Shared\Clock;
use Domain\Tenancy\Analytics\EventType;
use Domain\Tenancy\Analytics\EventV1;
use Domain\Tenancy\Scope;
use Domain\Tenancy\TenantId;
use Illuminate\Support\Facades\DB;
use SensitiveParameter;

final readonly class DatabaseAnalyticsEvents
{
    public function __construct(private Clock $clock) {}

    private function enabled(): bool
    {
        return app()->environment('testing') && config('dea-analytics-events.fixture_enabled')===true;
    }

    private function key(): string
    {
        $key=config('dea-analytics-events.fixture_key');
        if (!is_string($key) || !preg_match('/\A[a-f0-9]{64}\z/D',$key)) throw new ContextDenied();
        return hex2bin($key);
    }

    private function uuid(string $value): void
    {
        if (!preg_match('/\A[a-f0-9]{8}-[a-f0-9]{4}-[47][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}\z/D',$value)) throw new ContextDenied();
    }

    private function digest(#[SensitiveParameter] string $key,array $parts): string
    {
        return hash_hmac('sha256',json_encode($parts,JSON_THROW_ON_ERROR),$key);
    }

    public function record(Scope $scope,TenantId $tenant,int $revision,EventV1 $event,string $source,?string $membership=null,?string $branch=null): void
    {
        if (!$this->enabled()) return;
        $scope->requireTenant($tenant);
        if (DB::transactionLevel()<1 || $revision<1 || $event->type->requiresSubject()!==($membership!==null) || $event->type->requiresBranch()!==($branch!==null)) throw new ContextDenied();
        $this->uuid($source);if ($membership!==null) $this->uuid($membership);if ($branch!==null) $this->uuid($branch);
        $id=$tenant->value;
        $parent=DB::table('dea_tenants')->where('id',$id)->where('state','active')->lockForUpdate()->first();
        if (!$parent || (int)$parent->revision!==$revision || DB::table('dea_legacy_migrations')->where('tenant_id',$id)->exists()) throw new ContextDenied();
        if ($membership!==null && !DB::table('dea_player_memberships')->where('tenant_id',$id)->where('id',$membership)->where('state','active')->exists()) throw new ContextDenied();
        if ($branch!==null && !DB::table('dea_branches')->where('tenant_id',$id)->where('id',$branch)->where('state','active')->exists()) throw new ContextDenied();
        $now=$this->clock->now()->setTimezone(new \DateTimeZone('UTC'));$at=TenantRows::stamp($now);
        if ($event->occurredAt>$at || $event->occurredAt<=TenantRows::stamp($now->modify('-'.EventV1::RETENTION_DAYS.' days'))) throw new ContextDenied();
        $key=$this->key();$fingerprint=$this->digest($key,['dea44-key-v1',$id]);
        $state=DB::table('dea_analytics_event_state')->where('tenant_id',$id)->lockForUpdate()->first();
        if (!$state) DB::table('dea_analytics_event_state')->insert(['tenant_id'=>$id,'key_fingerprint'=>$fingerprint,'first_observed_at'=>$at,'purged_through'=>null]);
        elseif (!hash_equals($state->key_fingerprint,$fingerprint) || ($state->purged_through!==null && $event->occurredAt<=$state->purged_through)) throw new ContextDenied();
        $eventId=$this->digest($key,['dea44-event-v1',$id,$event->type->value,$source]);
        $subject=$membership===null?null:$this->digest($key,['dea44-subject-v1',$id,$membership]);
        $body=['tenant_id'=>$id,'event_id'=>$eventId,'schema_version'=>EventV1::VERSION,'type'=>$event->type->value,'tenant_revision'=>$revision,'occurred_at'=>$event->occurredAt,'subject_ref'=>$subject,'branch_id'=>$branch,'dimensions'=>json_encode($event->dimensions,JSON_THROW_ON_ERROR)];
        $body['payload_digest']=$this->digest($key,['dea44-payload-v1',$body]);
        $old=DB::table('dea_analytics_events')->where('tenant_id',$id)->where('event_id',$eventId)->lockForUpdate()->first();
        if ($old) {
            foreach ($body as $field=>$value) {
                if ($value===null ? $old->$field!==null : (string)$old->$field!==(string)$value) throw new ContextDenied();
            }
            return;
        }
        DB::table('dea_analytics_events')->insert($body+['recorded_at'=>$at]);
    }

    public function capture(string $tenant,int $revision,EventType $type,string $source,array $dimensions=[],?string $membership=null,?string $branch=null): void
    {
        if (!$this->enabled()) return;
        $id=new TenantId($tenant);
        $this->record(Scope::tenant($id),$id,$revision,new EventV1($type,$this->clock->now(),$dimensions),$source,$membership,$branch);
    }

    public function retentionEvidence(Scope $scope,TenantId $tenant,int $revision,\DateTimeImmutable $until): array
    {
        if (!$this->enabled() || DB::transactionLevel()<1) throw new ContextDenied();
        $scope->requireTenant($tenant);$id=$tenant->value;
        $parent=DB::table('dea_tenants')->where('id',$id)->where('state','active')->lockForUpdate()->first();
        if (!$parent || (int)$parent->revision!==$revision || DB::table('dea_legacy_migrations')->where('tenant_id',$id)->exists()) throw new ContextDenied();
        $now=$this->clock->now()->setTimezone(new \DateTimeZone('UTC'));
        if ($until>$now) throw new ContextDenied();
        $cutoff=TenantRows::stamp($now->modify('-'.EventV1::RETENTION_DAYS.' days'));
        $end=TenantRows::stamp($until);$key=$this->key();
        $state=DB::table('dea_analytics_event_state')->where('tenant_id',$id)->lockForUpdate()->first();
        if (!$state) return ['first_observed_at'=>null,'retained_after'=>$cutoff,'purged_through'=>null,'rows'=>[],'truncated'=>false];
        if (!hash_equals($state->key_fingerprint,$this->digest($key,['dea44-key-v1',$id]))) throw new ContextDenied();
        if (TenantRows::parseTimestamp($state->first_observed_at)>$now) throw new ContextDenied();
        if ($state->purged_through!==null) {TenantRows::parseTimestamp($state->purged_through);$cutoff=max($cutoff,$state->purged_through);}
        $rows=DB::table('dea_analytics_events')->where('tenant_id',$id)->where('occurred_at','>',$cutoff)->where('occurred_at','<',$end)
            ->whereIn('type',[EventType::PlayerProfiled->value,EventType::RankedRunVerified->value,EventType::PracticeRunVerified->value])->orderBy('occurred_at')->orderBy('event_id')->limit(10001)->get();
        $meta=['first_observed_at'=>$state->first_observed_at,'retained_after'=>$cutoff,'purged_through'=>$state->purged_through];
        if ($rows->count()>10000) return $meta+['rows'=>[],'truncated'=>true];
        $out=[];
        foreach ($rows as $row) {
            $type=EventType::tryFrom($row->type);
            if ((int)$row->schema_version!==EventV1::VERSION || !$type || $row->tenant_id!==$id || (int)$row->tenant_revision<1 || (int)$row->tenant_revision>$revision || $row->branch_id!==null || !is_string($row->subject_ref) || !preg_match('/\\A[a-f0-9]{64}\\z/D',$row->subject_ref) || !preg_match('/\\A[a-f0-9]{64}\\z/D',$row->event_id)) throw new ContextDenied();
            $occurred=TenantRows::parseTimestamp($row->occurred_at);$recorded=TenantRows::parseTimestamp($row->recorded_at);
            if ($recorded<$occurred || $recorded>$now || $row->recorded_at<$state->first_observed_at) throw new ContextDenied();
            $dimensions=json_decode($row->dimensions,true,8,JSON_THROW_ON_ERROR);
            if (!is_array($dimensions)) throw new ContextDenied();
            $event=new EventV1($type,$occurred,$dimensions);
            if (json_encode($event->dimensions,JSON_THROW_ON_ERROR)!==$row->dimensions) throw new ContextDenied();
            $body=['tenant_id'=>$id,'event_id'=>$row->event_id,'schema_version'=>(int)$row->schema_version,'type'=>$row->type,'tenant_revision'=>(int)$row->tenant_revision,'occurred_at'=>$row->occurred_at,'subject_ref'=>$row->subject_ref,'branch_id'=>null,'dimensions'=>$row->dimensions];
            if (!hash_equals($row->payload_digest,$this->digest($key,['dea44-payload-v1',$body]))) throw new ContextDenied();
            $out[]=['subject'=>$row->subject_ref,'type'=>$type->value,'occurred_at'=>$occurred,'game'=>$event->dimensions['game']??null];
        }
        return $meta+['rows'=>$out,'truncated'=>false];
    }

    public function purge(Scope $scope,TenantId $tenant,int $limit=1000): array
    {
        if (!app()->environment('testing') || $limit<1 || $limit>1000) throw new ContextDenied();
        $scope->requireTenant($tenant);
        return DB::transaction(function() use ($tenant,$limit): array {
            $id=$tenant->value;
            if (!DB::table('dea_tenants')->where('id',$id)->lockForUpdate()->first()) throw new ContextDenied();
            if (DB::table('dea_privacy_holds')->where('tenant_id',$id)->whereNull('released_at')->exists()) throw new ContextDenied();
            $cutoff=TenantRows::stamp($this->clock->now()->setTimezone(new \DateTimeZone('UTC'))->modify('-'.EventV1::RETENTION_DAYS.' days'));
            $state=DB::table('dea_analytics_event_state')->where('tenant_id',$id)->lockForUpdate()->first();
            $q=DB::table('dea_analytics_events')->where('tenant_id',$id)->where('occurred_at','<=',$cutoff);
            $ids=(clone $q)->orderBy('occurred_at')->orderBy('event_id')->limit($limit)->pluck('event_id')->all();
            $deleted=$ids===[]?0:(clone $q)->whereIn('event_id',$ids)->delete();
            $more=(clone $q)->exists();
            if ($state && !$more && ($state->purged_through===null || $state->purged_through<$cutoff)) DB::table('dea_analytics_event_state')->where('tenant_id',$id)->update(['purged_through'=>$cutoff]);
            return ['deleted'=>$deleted,'more'=>$more,'cutoff_utc'=>$cutoff];
        },3);
    }
}
