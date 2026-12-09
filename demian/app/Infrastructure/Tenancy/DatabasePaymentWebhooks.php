<?php
declare(strict_types=1);
namespace App\Infrastructure\Tenancy;

use App\Application\Tenancy\ContextDenied;
use App\Application\Tenancy\Payments\SandboxWebhookVerifier;
use Domain\Shared\Clock;
use Domain\Tenancy\Scope;
use Domain\Tenancy\TenantId;
use Illuminate\Support\Facades\DB;
use SensitiveParameter;

/** Testing-only, trusted ingress. No public endpoint, settlement or dispatch. */
final readonly class DatabasePaymentWebhooks
{
    public function __construct(private SandboxWebhookVerifier $verifier,private DatabasePaymentIntents $intents,private Clock $clock) {}
    public function ingest(Scope $platform,TenantId $tenant,#[SensitiveParameter] string $raw,string $timestamp,string $keyId,#[SensitiveParameter] string $signature,#[SensitiveParameter] array $keys): array
    {
        $platform->requirePlatform();
        if (!app()->environment('testing') || config('dea-payments.webhook_fixture_enabled')!==true) throw new ContextDenied();
        $event=$this->verifier->verify($raw,$timestamp,$keyId,$signature,$keys);
        return DB::transaction(function() use ($platform,$tenant,$event): array {
            // Parent lock is shared by payment, invoice and webhook commands.
            if (!DB::table('dea_tenants')->where('id',$tenant->value)->where('state','active')->lockForUpdate()->first()) throw new ContextDenied();
            $link=$this->intents->webhookCorrelation($platform,$tenant,$event->request,$event->referenceDigest,$event->status);
            $events=DB::table('dea_payment_webhook_events')->where('tenant_id',$tenant->value);
            $existing=(clone $events)->where('event_id',$event->eventId)->first();
            if ($existing) {
                if ($existing->intent_id!==$link['intent_id'] || !hash_equals($existing->payload_digest,$event->payloadDigest)) throw new ContextDenied();
                return ['event_id'=>$event->eventId,'disposition'=>$existing->disposition,'duplicate'=>true,'settled'=>false];
            }
            // Provider event identity is global. A foreign tenant cannot claim an existing ID.
            if (DB::table('dea_payment_webhook_events')->where('event_id',$event->eventId)->exists()) throw new ContextDenied();
            $stream=(clone $events)->where('intent_id',$link['intent_id']);
            $latest=(clone $stream)->where('disposition','queued')->orderByDesc('sequence')->first();
            if ((clone $stream)->where('sequence',$event->sequence)->exists()) throw new ContextDenied();
            $disposition=$latest && $event->sequence<(int)$latest->sequence?'stale':'queued';
            // Contradictory terminal events require explicit reconciliation rather than automated progression.
            if ($latest && ($latest->outcome!==$event->status || !hash_equals($latest->reference_digest,$event->referenceDigest))) throw new ContextDenied();
            $at=TenantRows::stamp($this->clock->now());
            DB::table('dea_payment_webhook_events')->insert(['tenant_id'=>$tenant->value,'event_id'=>$event->eventId,'intent_id'=>$link['intent_id'],'sequence'=>$event->sequence,'outcome'=>$event->status,'reference_digest'=>$event->referenceDigest,'payload_digest'=>$event->payloadDigest,'disposition'=>$disposition,'received_at'=>$at]);
            if ($disposition==='queued') DB::table('dea_payment_webhook_outbox')->insert(['tenant_id'=>$tenant->value,'event_id'=>$event->eventId,'state'=>'pending','created_at'=>$at]);
            return ['event_id'=>$event->eventId,'disposition'=>$disposition,'duplicate'=>false,'settled'=>false];
        },3);
    }
}
