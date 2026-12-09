<?php
declare(strict_types=1);
namespace Tests\Feature;

use App\Application\Tenancy\StaffSessionService;
use App\Infrastructure\Tenancy\DatabaseAnalyticsEvents;
use App\Infrastructure\Tenancy\DatabaseAuditIntegrity;
use App\Infrastructure\Tenancy\DatabasePlayerBoundary;
use App\Infrastructure\Tenancy\DatabasePlayerPrivacy;
use Domain\Tenancy\Scope;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\Support\Dea21Fixture as F;
use Tests\Support\NativeSettlementFixture as N;
use Tests\TestCase;

final class PlayerPrivacyGovernanceTest extends TestCase
{
    use RefreshDatabase;

    private function deny(callable $fn): void
    {
        try {$fn();self::fail('Invalid privacy operation accepted.');}
        catch(\DomainException $e){self::assertNotSame('',$e->getMessage());}
    }

    private function player($tenant,string $owner,string $name): array
    {
        $p=app(DatabasePlayerBoundary::class);
        $r=$p->registerPlayer($tenant->host->value,$owner,F::PASSWORD);
        $token=$p->exchange($tenant->host->value,$r['enrollment']);
        $p->nativeProfile($tenant->host->value,$token,$name,'native-fixture-v1',true);
        return [$r['membership_id'],$token];
    }

    public function test_subject_request_and_redacted_export_are_scoped_and_idempotent(): void
    {
        N::enable();[$a,$oa]=F::tenant(1);[$b,$ob]=F::tenant(2);
        [$member,$token]=$this->player($a,$oa,'Private Alpha');
        [$other,$otherToken]=$this->player($a,$oa,'Private Beta');
        [$foreign,$foreignToken]=$this->player($b,$ob,'Private Gamma');
        $p=app(DatabasePlayerBoundary::class);$h=$a->host->value;$id=(string)Str::uuid();
        $this->deny(fn()=>$p->privacyRequest($h,$token,$id,'access'));
        config(['dea-privacy.fixture_enabled'=>true]);
        $this->deny(fn()=>$p->privacyRequest($h,$oa,$id,'access'));
        $this->deny(fn()=>$p->privacyRequest($b->host->value,$token,$id,'access'));
        $this->deny(fn()=>$p->privacyRequest($h,$token,$id,'unknown'));
        $r=$p->privacyRequest($h,$token,$id,'access');
        self::assertSame('requested',$r['state']);self::assertFalse($r['duplicate']);
        self::assertTrue($p->privacyRequest($h,$token,$id,'access')['duplicate']);
        $this->deny(fn()=>$p->privacyRequest($h,$token,$id,'erasure'));
        $this->deny(fn()=>$p->privacyRequest($h,$otherToken,$id,'access'));
        $this->deny(fn()=>$p->privacyRequest($h,$token,(string)Str::uuid(),'access'));
        $this->deny(fn()=>$p->privacyExport($h,$otherToken,$id));
        $this->deny(fn()=>$p->privacyExport($b->host->value,$foreignToken,$id));
        $this->deny(fn()=>$p->privacyExport($h,$oa,$id));
        $this->deny(fn()=>$p->privacyReview($h,$oa,F::PASSWORD,$member,$id,1,'restrict_and_redact'));
        $report=$p->privacyExport($h,$token,$id);
        self::assertSame('Private Alpha',$report['profile']['display_name']);self::assertSame('exported',$report['request']['state']);self::assertSame(2,$report['request']['revision']);
        self::assertSame('exported',$report['requests'][0]['state']);self::assertFalse($report['request']['erasure_completed']);
        self::assertSame('allowlisted_native_summary_not_complete_subject_access',$report['coverage']);
        $json=json_encode($report,JSON_THROW_ON_ERROR);
        foreach([$token,hash('sha256',$token),$member,$other,$foreign,'Private Beta','Private Gamma','password_hash','token_digest','replay_digest'] as $excluded)self::assertStringNotContainsString($excluded,$json);
        self::assertSame(2,$p->privacyExport($h,$token,$id)['request']['revision']);
        self::assertSame(1,DB::table('dea_privacy_requests')->count());
    }

    public function test_hold_aware_review_redacts_only_unused_profile_and_revokes_scoped_access(): void
    {
        N::enable();[$a,$oa]=F::tenant(1);[$b,$ob]=F::tenant(2);[, $cashier]=F::cashier($a,$oa,3,'checkout-1');
        [$member,$token]=$this->player($a,$oa,'Private Alpha');[$foreign,$foreignToken]=$this->player($b,$ob,'Private Gamma');
        $p=app(DatabasePlayerBoundary::class);$h=$a->host->value;$id=(string)Str::uuid();$hold1=(string)Str::uuid();$hold2=(string)Str::uuid();
        $recovery=$p->nativeRecoveryCode($h,$token);
        config(['dea-privacy.fixture_enabled'=>true,'dea-audit-integrity.fixture_enabled'=>true,'dea-audit-integrity.fixture_key'=>str_repeat('a',64)]);
        $audit=app(DatabaseAuditIntegrity::class);$scope=Scope::tenant($a->tenantId);$before=$audit->capture($scope)['checkpoint'];
        $p->privacyRequest($h,$token,$id,'erasure');
        $this->deny(fn()=>$p->privacyReview($h,$cashier,F::PASSWORD,$member,$id,1,'restrict_and_redact'));
        $this->deny(fn()=>$p->privacyReview($h,$oa,'incorrect-password',$member,$id,1,'restrict_and_redact'));
        $this->deny(fn()=>$p->privacyReview($h,$oa,F::PASSWORD,$foreign,$id,1,'restrict_and_redact'));
        $this->deny(fn()=>$p->privacyHold($h,$oa,F::PASSWORD,$foreign,$hold1,'legal_review'));
        self::assertTrue($p->privacyHold($h,$oa,F::PASSWORD,$member,$hold1,'legal_review')['active']);
        self::assertTrue($p->privacyHold($h,$oa,F::PASSWORD,$member,$hold1,'legal_review')['duplicate']);
        $p->privacyHold($h,$oa,F::PASSWORD,$member,$hold2,'security_investigation');
        $this->deny(fn()=>$p->privacyReview($h,$oa,F::PASSWORD,$member,$id,1,'restrict_and_redact'));
        $d=$p->privacyReview($h,$oa,F::PASSWORD,$member,$id,1,'defer_review');
        self::assertSame('deferred',$d['state']);self::assertSame(2,$d['revision']);
        self::assertTrue($p->privacyHold($h,$oa,F::PASSWORD,$member,$hold1,'legal_review',true)['active']);
        $this->deny(fn()=>$p->privacyReview($h,$oa,F::PASSWORD,$member,$id,2,'restrict_and_redact'));
        self::assertFalse($p->privacyHold($h,$oa,F::PASSWORD,$member,$hold2,'security_investigation',true)['active']);
        $this->deny(fn()=>$p->privacyReview($h,$oa,F::PASSWORD,$member,$id,1,'restrict_and_redact'));
        $result=$p->privacyReview($h,$oa,F::PASSWORD,$member,$id,2,'restrict_and_redact');
        self::assertSame('restricted_profile_redacted',$result['state']);self::assertFalse($result['erasure_completed']);
        self::assertTrue($p->privacyReview($h,$oa,F::PASSWORD,$member,$id,2,'restrict_and_redact')['duplicate']);
        self::assertSame('Removed player',DB::table('dea_native_players')->where(['tenant_id'=>$a->tenantId->value,'membership_id'=>$member])->value('display_name'));
        self::assertSame('revoked',DB::table('dea_player_memberships')->where(['tenant_id'=>$a->tenantId->value,'id'=>$member])->value('state'));
        self::assertSame(2,DB::table('dea_privacy_holds')->whereNotNull('released_at')->count());
        $this->deny(fn()=>$p->privacyRequest($h,$token,(string)Str::uuid(),'access'));
        $this->deny(fn()=>$p->nativeRecover($h,$recovery));
        $this->deny(fn()=>$p->recoverPlayer($h,$oa,F::PASSWORD,$member));
        self::assertSame('Private Gamma',DB::table('dea_native_players')->where(['tenant_id'=>$b->tenantId->value,'membership_id'=>$foreign])->value('display_name'));
        self::assertSame('requested',$p->privacyRequest($b->host->value,$foreignToken,(string)Str::uuid(),'access')['state']);
        self::assertTrue($audit->inspect($scope,$before)['external_anchor_verified']);
        self::assertSame(2,DB::table('dea_authorization_audit')->where('permission','privacy.request.review')->count());
    }

    public function test_ranked_history_is_preserved_and_holds_block_analytics_purge_even_when_disabled(): void
    {
        $clock=N::enable();config(['dea-privacy.fixture_enabled'=>true,'dea-analytics-events.fixture_enabled'=>true,'dea-analytics-events.fixture_key'=>str_repeat('b',64)]);
        [$a,$oa]=F::tenant(1);[$b,$ob]=F::tenant(2);
        $d=$clock->seed($a,$oa);$p=app(DatabasePlayerBoundary::class);$h=$a->host->value;
        $enrollment=$p->recoverPlayer($h,$oa,F::PASSWORD,$d['member']);$token=$p->exchange($h,$enrollment);
        [$foreign,$foreignToken]=$this->player($b,$ob,'Other player');
        $access=(string)Str::uuid();$p->privacyRequest($h,$token,$access,'access');
        $export=$p->privacyExport($h,$token,$access);self::assertCount(1,$export['ranked_runs']);self::assertSame($d['score'],(int)$export['ranked_runs'][0]['score']);
        self::assertStringNotContainsString($d['run'],json_encode($export,JSON_THROW_ON_ERROR));
        $id=(string)Str::uuid();$p->privacyRequest($h,$token,$id,'erasure');
        $this->deny(fn()=>$p->privacyReview($h,$oa,F::PASSWORD,$d['member'],$id,1,'restrict_and_redact'));
        self::assertSame('deferred',$p->privacyReview($h,$oa,F::PASSWORD,$d['member'],$id,1,'defer_review')['state']);
        $hold=(string)Str::uuid();$p->privacyHold($h,$oa,F::PASSWORD,$d['member'],$hold,'financial_dispute');
        $events=app(DatabaseAnalyticsEvents::class);$clock->at=$clock->at->modify('+91 days');
        config(['dea-privacy.fixture_enabled'=>false]);
        $this->deny(fn()=>$events->purge(Scope::tenant($a->tenantId),$a->tenantId));
        self::assertSame(1,$events->purge(Scope::tenant($b->tenantId),$b->tenantId)['deleted']);
        self::assertSame(4,DB::table('dea_analytics_events')->where('tenant_id',$a->tenantId->value)->count());
        self::assertNull(DB::table('dea_analytics_event_state')->where('tenant_id',$a->tenantId->value)->value('purged_through'));
        config(['dea-privacy.fixture_enabled'=>true]);
        $oa=app(StaffSessionService::class)->signIn($h,'fixture.dea21.owner1',F::PASSWORD,$a->ownerMembershipId)->token();
        $p->privacyHold($h,$oa,F::PASSWORD,$d['member'],$hold,'financial_dispute',true);
        self::assertSame(4,$events->purge(Scope::tenant($a->tenantId),$a->tenantId)['deleted']);
        self::assertSame(1,DB::table('dea_native_runs')->where('tenant_id',$a->tenantId->value)->count());
        self::assertSame(1,DB::table('dea_native_replays')->where('tenant_id',$a->tenantId->value)->count());
        self::assertSame('Native player',DB::table('dea_native_players')->where(['tenant_id'=>$a->tenantId->value,'membership_id'=>$d['member']])->value('display_name'));
    }
}
