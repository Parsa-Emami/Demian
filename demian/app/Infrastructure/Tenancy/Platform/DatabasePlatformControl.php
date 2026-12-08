<?php

declare(strict_types=1);

namespace App\Infrastructure\Tenancy\Platform;

use App\Application\Tenancy\Platform\PlatformDenied;
use App\Application\Tenancy\Platform\PlatformGrant;
use App\Application\Tenancy\Platform\SupportChallenge;
use App\Infrastructure\Tenancy\TenantRows;
use DateTimeImmutable;
use Domain\Shared\Clock;
use Domain\Tenancy\TenantId;
use Illuminate\Support\Facades\DB;
use SensitiveParameter;

final readonly class DatabasePlatformControl
{
    public function __construct(private Clock $clock) {}

    private function digest(string $purpose,#[SensitiveParameter] string $token): string
    {
        if (!preg_match('/\A[0-9a-f]{64}\z/D',$token)) throw new PlatformDenied();
        return hash('sha256','dea-platform-v1|'.$purpose.'|'.$token);
    }

    private function audit(string $operator,string $action,?string $tenant=null,?string $reason=null): void
    {
        DB::table('dea_platform_audit')->insert(['operator_id'=>$operator,'tenant_id'=>$tenant,'action'=>$action,'reason_digest'=>$reason,'occurred_at'=>TenantRows::stamp($this->clock->now())]);
    }

    private function validTime(object $row,DateTimeImmutable $now): bool
    {
        $issued=TenantRows::parseTimestamp($row->issued_at);
        $expires=TenantRows::parseTimestamp($row->expires_at);
        return $issued<=$now && $expires>$now && $expires>$issued;
    }

    private function earlier(DateTimeImmutable $a,DateTimeImmutable $b): DateTimeImmutable { return $a<$b?$a:$b; }

    public function signIn(string $login,#[SensitiveParameter] string $password): PlatformGrant
    {
        if (!OperatorBootstrap::validLogin($login) || !OperatorBootstrap::validPassword($password)) throw new PlatformDenied();
        return DB::transaction(function () use ($login,$password): PlatformGrant {
            $op=DB::table('dea_platform_operators')->where('login',$login)->where('enabled',true)->lockForUpdate()->first();
            if (!$op || $op->login!==$login || !password_verify($password,$op->password_hash)) throw new PlatformDenied();
            $token=bin2hex(random_bytes(32));$now=$this->clock->now();$expires=$now->modify('+15 minutes');
            DB::table('dea_platform_sessions')->insert(['token_digest'=>$this->digest('session',$token),'operator_id'=>$op->id,'operator_revision'=>(int)$op->revision,'issued_at'=>TenantRows::stamp($now),'expires_at'=>TenantRows::stamp($expires),'revoked_at'=>null]);
            $this->audit($op->id,'session.sign-in');
            return new PlatformGrant($token,$expires);
        });
    }

    private function current(#[SensitiveParameter] string $session): array
    {
        $digest=$this->digest('session',$session);
        $row=DB::table('dea_platform_sessions')->where('token_digest',$digest)->lockForUpdate()->first();
        if (!$row || $row->revoked_at!==null || !$this->validTime($row,$this->clock->now())) throw new PlatformDenied();
        $op=DB::table('dea_platform_operators')->where('id',$row->operator_id)->where('enabled',true)->lockForUpdate()->first();
        if (!$op || (int)$op->revision!==(int)$row->operator_revision) throw new PlatformDenied();
        return [$row,$op];
    }

    private function message(object $row): string
    {
        return implode("\n",['DEA-PLATFORM-SUPPORT-V1','action=tenant.metadata.read','challenge='.$row->id,'tenant='.$row->tenant_id,'revision='.$row->tenant_revision,'reason='.$row->reason_digest,'expires='.$row->expires_at]);
    }

    public function challenge(#[SensitiveParameter] string $session,TenantId $tenant,string $reasonDigest): SupportChallenge
    {
        if (!preg_match('/\A[0-9a-f]{64}\z/D',$reasonDigest)) throw new PlatformDenied();
        return DB::transaction(function () use ($session,$tenant,$reasonDigest): SupportChallenge {
            [$row,$op]=$this->current($session);
            $target=DB::table('dea_tenants')->where('id',$tenant->value)->lockForUpdate()->first();
            if (!$target) throw new PlatformDenied();
            $now=$this->clock->now();$expires=$this->earlier($now->modify('+2 minutes'),TenantRows::parseTimestamp($row->expires_at));
            if ($expires<=$now) throw new PlatformDenied();
            $challenge=['id'=>bin2hex(random_bytes(32)),'session_digest'=>$row->token_digest,'tenant_id'=>$tenant->value,'tenant_revision'=>(int)$target->revision,'reason_digest'=>$reasonDigest,'issued_at'=>TenantRows::stamp($now),'expires_at'=>TenantRows::stamp($expires),'consumed_at'=>null];
            DB::table('dea_platform_challenges')->insert($challenge);
            $this->audit($op->id,'support.challenge',$tenant->value,$reasonDigest);
            return new SupportChallenge($challenge['id'],$this->message((object)$challenge),$expires);
        });
    }

    public function openSupport(#[SensitiveParameter] string $session,string $challengeId,#[SensitiveParameter] string $signature): PlatformGrant
    {
        if (!preg_match('/\A[0-9a-f]{64}\z/D',$challengeId) || strlen($signature)>256 || strlen($signature)<1) throw new PlatformDenied();
        return DB::transaction(function () use ($session,$challengeId,$signature): PlatformGrant {
            [$row,$op]=$this->current($session);
            $challenge=DB::table('dea_platform_challenges')->where('id',$challengeId)->where('session_digest',$row->token_digest)->lockForUpdate()->first();
            if (!$challenge || $challenge->consumed_at!==null || !$this->validTime($challenge,$this->clock->now())) throw new PlatformDenied();
            if (openssl_verify($this->message($challenge),$signature,$op->public_key,OPENSSL_ALGO_SHA256)!==1) throw new PlatformDenied();
            $target=DB::table('dea_tenants')->where('id',$challenge->tenant_id)->lockForUpdate()->first();
            if (!$target || (int)$target->revision!==(int)$challenge->tenant_revision) throw new PlatformDenied();
            $now=$this->clock->now();$expires=$this->earlier($now->modify('+5 minutes'),TenantRows::parseTimestamp($row->expires_at));
            if ($expires<=$now || !$this->validTime($challenge,$now)) throw new PlatformDenied();
            if (DB::table('dea_platform_challenges')->where('id',$challengeId)->whereNull('consumed_at')->update(['consumed_at'=>TenantRows::stamp($now)])!==1) throw new PlatformDenied();
            $token=bin2hex(random_bytes(32));
            DB::table('dea_platform_support_grants')->insert(['token_digest'=>$this->digest('support',$token),'session_digest'=>$row->token_digest,'challenge_id'=>$challengeId,'tenant_id'=>$challenge->tenant_id,'tenant_revision'=>(int)$challenge->tenant_revision,'reason_digest'=>$challenge->reason_digest,'issued_at'=>TenantRows::stamp($now),'expires_at'=>TenantRows::stamp($expires),'revoked_at'=>null]);
            $this->audit($op->id,'support.open',$challenge->tenant_id,$challenge->reason_digest);
            return new PlatformGrant($token,$expires);
        });
    }

    private function support(object $session,#[SensitiveParameter] string $grant,TenantId $tenant): object
    {
        $row=DB::table('dea_platform_support_grants')->where('token_digest',$this->digest('support',$grant))->where('session_digest',$session->token_digest)->where('tenant_id',$tenant->value)->lockForUpdate()->first();
        if (!$row || $row->revoked_at!==null || !$this->validTime($row,$this->clock->now())) throw new PlatformDenied();
        return $row;
    }

    public function readTenantMetadata(#[SensitiveParameter] string $session,#[SensitiveParameter] string $grant,TenantId $tenant): array
    {
        return DB::transaction(function () use ($session,$grant,$tenant): array {
            [$row,$op]=$this->current($session);$support=$this->support($row,$grant,$tenant);
            $target=DB::table('dea_tenants')->where('id',$tenant->value)->lockForUpdate()->first();
            if (!$target || (int)$target->revision!==(int)$support->tenant_revision || !$this->validTime($support,$this->clock->now()) || !$this->validTime($row,$this->clock->now())) throw new PlatformDenied();
            $s=TenantRows::tenant($target)->snapshot();
            $this->audit($op->id,'support.read',$tenant->value,$support->reason_digest);
            return ['tenant_id'=>$s->id->value,'state'=>$s->state->value,'revision'=>$s->revision];
        });
    }

    public function closeSupport(#[SensitiveParameter] string $session,#[SensitiveParameter] string $grant,TenantId $tenant): void
    {
        DB::transaction(function () use ($session,$grant,$tenant): void {
            [$row,$op]=$this->current($session);$support=$this->support($row,$grant,$tenant);
            if (DB::table('dea_platform_support_grants')->where('token_digest',$support->token_digest)->whereNull('revoked_at')->update(['revoked_at'=>TenantRows::stamp($this->clock->now())])!==1) throw new PlatformDenied();
            $this->audit($op->id,'support.closed',$tenant->value,$support->reason_digest);
        });
    }

    public function analyticsRollup(#[SensitiveParameter] string $session): array
    {
        if (!app()->environment('testing') || config('dea-analytics.platform_fixture_enabled')!==true) throw new PlatformDenied();
        return DB::transaction(function () use ($session): array {
            [, $op]=$this->current($session);
            $eligible=DB::table('dea_tenants as t')->where('t.state','active')->whereNotExists(function($q){$q->selectRaw('1')->from('dea_legacy_migrations as m')->whereColumn('m.tenant_id','t.id');});
            $count=(int)(clone $eligible)->count();
            $this->audit($op->id,'analytics.rollup.read');
            if ($count<3) return ['schema'=>1,'suppressed'=>true,'active_organizations'=>null,'active_branches'=>null,'production_authorized'=>false];
            $branches=DB::table('dea_branches')->where('state','active')->whereIn('tenant_id',(clone $eligible)->select('t.id'))->count();
            return ['schema'=>1,'suppressed'=>false,'active_organizations'=>$count,'active_branches'=>(int)$branches,'production_authorized'=>false];
        },3);
    }

    public function revenueAnalytics(#[SensitiveParameter] string $session,int $days): array
    {
        if (!app()->environment('testing') || config('dea-saas-revenue.fixture_enabled')!==true) throw new PlatformDenied();
        return DB::transaction(function() use ($session,$days): array {
            [, $op]=$this->current($session);
            $report=app(DatabaseSaasRevenue::class)->inspect(\Domain\Tenancy\Scope::platform(),$days);
            $this->audit($op->id,'analytics.saas-revenue.read');
            return $report;
        },3);
    }

    public function signOut(#[SensitiveParameter] string $session): void
    {
        DB::transaction(function () use ($session): void {
            [$row,$op]=$this->current($session);
            if (DB::table('dea_platform_sessions')->where('token_digest',$row->token_digest)->whereNull('revoked_at')->update(['revoked_at'=>TenantRows::stamp($this->clock->now())])!==1) throw new PlatformDenied();
            $this->audit($op->id,'session.signed-out');
        });
    }
}
