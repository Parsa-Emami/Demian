<?php
declare(strict_types=1);
namespace App\Infrastructure\Tenancy;

use App\Application\Tenancy\ContextDenied;
use Domain\Tenancy\Analytics\EventType;
use App\Application\Tenancy\HostName;
use App\Application\Tenancy\StaffSessionService;
use App\Application\Tenancy\ResolvedTenant;
use Domain\Tenancy\Staff\StaffRole;
use Domain\Tenancy\Player\PlayerIdentityId;
use Domain\Tenancy\Player\PlayerMembershipId;
use Illuminate\Support\Str;
use Domain\Shared\Clock;
use Domain\Tenancy\Scope;
use Domain\Tenancy\TenantId;
use Illuminate\Support\Facades\DB;
use SensitiveParameter;

final readonly class DatabasePlayerBoundary
{
    public function __construct(private Clock $clock,private StaffSessionService $staff,private DatabaseIdentityProvisioner $identities) {}

    private function gate(): void
    {
        if (!app()->environment('testing') || config('dea-player-boundary.fixture_enabled')!==true || !LegacyHostBoundary::enabled()) throw new ContextDenied();
    }
    private function uuid(string $id): void
    {
        if (!preg_match('/\A[0-9a-f]{8}-[0-9a-f]{4}-[47][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\z/D',$id)) throw new ContextDenied();
    }
    private function digest(#[SensitiveParameter] string $token): string
    {
        if (!preg_match('/\A[0-9a-f]{64}\z/D',$token)) throw new ContextDenied();
        return hash('sha256',$token);
    }
    /** Every access rechecks the host, tenant and identity; lock the tenant before dependent rows. */
    private function context(string $raw,string $member): array
    {
        $this->gate();$this->uuid($member);
        $host=(new HostName($raw))->value;
        $at=$this->clock->now();
        $hint=DB::table('dea_verified_hosts')->where('host',$host)->first();
        if (!$hint) throw new ContextDenied();
        $t=DB::table('dea_tenants')->where('id',$hint->tenant_id)->where('state','active')->lockForUpdate()->first();
        if (!$t || DB::table('dea_legacy_migrations')->where('tenant_id',$hint->tenant_id)->lockForUpdate()->first()) throw new ContextDenied();
        $h=DB::table('dea_verified_hosts')->where('host',$host)->where('tenant_id',$t->id)->lockForUpdate()->first();
        if (!$h || $h->host!==$host || $h->revoked_at!==null || TenantRows::parseTimestamp($h->verified_at)>$at) throw new ContextDenied();
        // A configured legacy origin must never also serve tenant endpoints.
        LegacyHostBoundary::permitProvisioning(new HostName($host));
        $m=DB::table('dea_player_memberships')->where('tenant_id',$t->id)->where('id',$member)->where('state','active')->lockForUpdate()->first();
        if (!$m) throw new ContextDenied();
        $i=DB::table('dea_identities')->where('id',$m->identity_id)->where('kind','player')->where('enabled',true)->lockForUpdate()->first();
        if (!$i) throw new ContextDenied();
        return ['tenant_id'=>$t->id,'membership_id'=>$m->id,'identity_id'=>$i->id,'host'=>$host,'host_verified_at'=>$h->verified_at,'tenant_revision'=>(int)$t->revision,'identity_revision'=>(int)$i->revision];
    }
    private function tokenRecord(string $table,string $digest,string $host): array
    {
        $hint=DB::table($table)->where('token_digest',$digest)->first();
        if (!$hint || $hint->host!==(new HostName($host))->value) throw new ContextDenied();
        $context=$this->context($host,$hint->membership_id);
        $row=DB::table($table)->where('token_digest',$digest)->where('tenant_id',$context['tenant_id'])->lockForUpdate()->first();
        if (!$row || $row->closed_at!==null) throw new ContextDenied();
        foreach ($context as $key=>$value) if ((string)$row->$key!==(string)$value) throw new ContextDenied();
        $now=$this->clock->now();$issued=TenantRows::parseTimestamp($row->issued_at);$expires=TenantRows::parseTimestamp($row->expires_at);
        if ($issued>$now || $expires<=$now || $expires>$issued->modify(match($table){'dea_player_sessions'=>'+30 minutes','dea_native_recovery'=>'+20 minutes',default=>'+5 minutes'})) throw new ContextDenied();
        return $context+['token_digest'=>$digest];
    }
    private function mint(string $table,array $context,int $minutes): string
    {
        $secret=bin2hex(random_bytes(32));$now=$this->clock->now();
        DB::table($table)->insert($context+['token_digest'=>$this->digest($secret),'issued_at'=>TenantRows::stamp($now),'expires_at'=>TenantRows::stamp($now->modify('+'.$minutes.' minutes')),'closed_at'=>null]);
        return $secret;
    }

    /** Trusted platform fixture enrollment; no legacy password/token reuse. */
    public function enroll(Scope $platform,TenantId $tenant,string $host,string $membership): string
    {
        $platform->requirePlatform();$this->gate();
        return DB::transaction(function () use ($tenant,$host,$membership): string {
            $c=$this->context($host,$membership);
            if ($c['tenant_id']!==$tenant->value) throw new ContextDenied();
            DB::table('dea_player_enrollments')->where('tenant_id',$c['tenant_id'])->where('membership_id',$membership)->whereNull('closed_at')->update(['closed_at'=>TenantRows::stamp($this->clock->now())]);
            return $this->mint('dea_player_enrollments',$c,5);
        },3);
    }
    /** Operator-assisted fixture enrollment/recovery, not self-service identity proof. */
    private function owner(string $host,#[SensitiveParameter] string $token,#[SensitiveParameter] string $password): ResolvedTenant
    {
        $this->gate();
        $actor=$this->staff->authenticate($host,$token);
        if ($actor->role!==StaffRole::OrganizationOwner || $actor->branchId!==null || !DatabaseIdentityProvisioner::validPassword($password)) throw new ContextDenied();
        $identity=DB::table('dea_identities')->where('id',$actor->staffId->value)->where('kind','staff')->where('enabled',true)->lockForUpdate()->first();
        if (!$identity || !is_string($identity->password_hash) || !password_verify($password,$identity->password_hash)) throw new ContextDenied();
        $tenant=DB::table('dea_tenants')->where('id',$actor->tenantId->value)->where('state','active')->lockForUpdate()->first();
        if (!$tenant || (int)$tenant->revision!==$actor->tenantRevision || DB::table('dea_legacy_migrations')->where('tenant_id',$tenant->id)->lockForUpdate()->first()) throw new ContextDenied();
        LegacyHostBoundary::permitProvisioning($actor->host);
        return $actor;
    }
    private function auditOwner(ResolvedTenant $actor,string $action,string $membership): void
    {
        DB::table('dea_authorization_audit')->insert(['tenant_id'=>$actor->tenantId->value,'actor_staff_id'=>$actor->staffId->value,'actor_membership_id'=>$actor->membershipId->value,'actor_role'=>$actor->role->value,'permission'=>$action,'resource_id'=>$membership,'resource_revision'=>$actor->tenantRevision,'occurred_at'=>TenantRows::stamp($this->clock->now())]);
    }
    public function registerPlayer(string $host,#[SensitiveParameter] string $staffToken,#[SensitiveParameter] string $password): array
    {
        return DB::transaction(function () use ($host,$staffToken,$password): array {
            $a=$this->owner($host,$staffToken,$password);
            $identity=new PlayerIdentityId((string)Str::uuid());
            $member=new PlayerMembershipId((string)Str::uuid());
            $tenant=TenantRows::tenant(DB::table('dea_tenants')->where('id',$a->tenantId->value)->lockForUpdate()->first());
            $this->identities->createPlayer(Scope::platform(),$identity);
            $this->identities->linkPlayer(Scope::platform(),$tenant,$member,$identity);
            $secret=$this->enroll(Scope::platform(),$a->tenantId,$host,$member->value);
            $this->auditOwner($a,'player.fixture.register',$member->value);
            return ['membership_id'=>$member->value,'enrollment'=>$secret];
        },3);
    }
    public function recoverPlayer(string $host,#[SensitiveParameter] string $staffToken,#[SensitiveParameter] string $password,string $membership): string
    {
        return DB::transaction(function () use ($host,$staffToken,$password,$membership): string {
            $a=$this->owner($host,$staffToken,$password);
            $c=$this->context($host,$membership);
            if ($c['tenant_id']!==$a->tenantId->value) throw new ContextDenied();
            // Recovery immediately invalidates previous sessions, even if the recipient never exchanges the new secret.
            DB::table('dea_player_sessions')->where('tenant_id',$c['tenant_id'])->where('membership_id',$membership)->whereNull('closed_at')->update(['closed_at'=>TenantRows::stamp($this->clock->now())]);
            DB::table('dea_native_recovery')->where('tenant_id',$c['tenant_id'])->where('membership_id',$membership)->whereNull('closed_at')->update(['closed_at'=>TenantRows::stamp($this->clock->now())]);
            $secret=$this->enroll(Scope::platform(),$a->tenantId,$host,$membership);
            $this->auditOwner($a,'player.fixture.recover',$membership);
            return $secret;
        },3);
    }
    public function exchange(string $host,#[SensitiveParameter] string $enrollment): string
    {
        $this->gate();$digest=$this->digest($enrollment);
        return DB::transaction(function () use ($host,$digest): string {
            $c=$this->tokenRecord('dea_player_enrollments',$digest,$host);
            $at=TenantRows::stamp($this->clock->now());
            if (DB::table('dea_player_enrollments')->where('token_digest',$digest)->whereNull('closed_at')->update(['closed_at'=>$at])!==1) throw new ContextDenied();
            DB::table('dea_player_sessions')->where('tenant_id',$c['tenant_id'])->where('membership_id',$c['membership_id'])->whereNull('closed_at')->update(['closed_at'=>$at]);
            unset($c['token_digest']);
            return $this->mint('dea_player_sessions',$c,30);
        },3);
    }
    private function authorized(string $host,#[SensitiveParameter] string $token,callable $fn): mixed
    {
        $this->gate();$digest=$this->digest($token);
        return DB::transaction(fn()=>$fn($this->tokenRecord('dea_player_sessions',$digest,$host)),3);
    }
    private function nativeGate(): void
    {
        $this->gate();
        if (config('dea-native-plane.fixture_enabled')!==true) throw new ContextDenied();
    }

    public function nativeProfile(string $host,#[SensitiveParameter] string $session,string $name,string $policy,bool $accepted): array
    {
        $this->nativeGate();
        if (!$accepted || $policy!=='native-fixture-v1' || trim($name)!==$name || !preg_match('/\A[\pL\pN _-]{2,32}\z/uD',$name)) throw new ContextDenied();
        return $this->authorized($host,$session,function(array $c) use ($name,$policy): array {
            if (DB::table('dea_competition_player_links')->where('tenant_id',$c['tenant_id'])->where('membership_id',$c['membership_id'])->exists()) throw new ContextDenied();
            $key=['tenant_id'=>$c['tenant_id'],'membership_id'=>$c['membership_id']];
            $old=DB::table('dea_native_players')->where($key)->lockForUpdate()->first();
            if ($old) {
                if ($old->display_name!==$name || $old->policy_version!==$policy) throw new ContextDenied();
            } else {
                DB::table('dea_native_players')->insert($key+['display_name'=>$name,'policy_version'=>$policy,'accepted_at'=>TenantRows::stamp($this->clock->now())]);
                app(DatabaseAnalyticsEvents::class)->capture($c['tenant_id'],$c['tenant_revision'],EventType::PlayerProfiled,$c['membership_id'],[],$c['membership_id']);
            }
            return ['display_name'=>$name,'policy_version'=>$policy];
        });
    }
    private function requireNative(array $c): void
    {
        if (!DB::table('dea_native_players')->where('tenant_id',$c['tenant_id'])->where('membership_id',$c['membership_id'])->lockForUpdate()->first() || DB::table('dea_competition_player_links')->where('tenant_id',$c['tenant_id'])->where('membership_id',$c['membership_id'])->exists()) throw new ContextDenied();
    }
    /** Return a high-entropy recovery capability once; no email/SMS delivery or account discovery. */
    public function privacyRequest(string $host,#[SensitiveParameter] string $session,string $request,string $kind): array
    {
        $this->nativeGate();
        return $this->authorized($host,$session,function(array $c) use ($request,$kind): array {
            $this->requireNative($c);
            return app(DatabasePlayerPrivacy::class)->request(Scope::tenant(new TenantId($c['tenant_id'])),$c['membership_id'],$request,$kind);
        });
    }

    public function privacyExport(string $host,#[SensitiveParameter] string $session,string $request): array
    {
        $this->nativeGate();
        return $this->authorized($host,$session,function(array $c) use ($request): array {
            $this->requireNative($c);
            return app(DatabasePlayerPrivacy::class)->export(Scope::tenant(new TenantId($c['tenant_id'])),$c['membership_id'],$request);
        });
    }

    public function privacyReview(string $host,#[SensitiveParameter] string $staffToken,#[SensitiveParameter] string $password,string $membership,string $request,int $revision,string $decision): array
    {
        $this->nativeGate();
        return DB::transaction(function() use ($host,$staffToken,$password,$membership,$request,$revision,$decision): array {
            $actor=$this->owner($host,$staffToken,$password);
            $result=app(DatabasePlayerPrivacy::class)->review($actor->scope(),$membership,$request,$revision,$decision);
            if (!$result['duplicate']) $this->auditOwner($actor,'privacy.request.review',$membership);
            return $result;
        },3);
    }

    public function privacyHold(string $host,#[SensitiveParameter] string $staffToken,#[SensitiveParameter] string $password,string $membership,string $hold,string $reason,bool $release=false): array
    {
        $this->nativeGate();
        return DB::transaction(function() use ($host,$staffToken,$password,$membership,$hold,$reason,$release): array {
            $actor=$this->owner($host,$staffToken,$password);
            $result=app(DatabasePlayerPrivacy::class)->hold($actor->scope(),$membership,$hold,$reason,$release);
            if (!$result['duplicate']) $this->auditOwner($actor,$release?'privacy.hold.release':'privacy.hold.place',$membership);
            return $result;
        },3);
    }

    public function nativeRecoveryCode(string $host,#[SensitiveParameter] string $session): string
    {
        $this->nativeGate();
        return $this->authorized($host,$session,function(array $c): string {
            $this->requireNative($c);
            $q=DB::table('dea_native_recovery')->where('tenant_id',$c['tenant_id'])->where('membership_id',$c['membership_id']);
            if ((clone $q)->where('issued_at','>=',TenantRows::stamp($this->clock->now()->modify('-1 hour')))->count()>=3) throw new ContextDenied();
            $q->whereNull('closed_at')->update(['closed_at'=>TenantRows::stamp($this->clock->now())]);
            unset($c['token_digest']);
            return $this->mint('dea_native_recovery',$c,20);
        });
    }
    public function nativeRecover(string $host,#[SensitiveParameter] string $code): string
    {
        $this->nativeGate();$digest=$this->digest($code);
        return DB::transaction(function() use ($host,$digest): string {
            $c=$this->tokenRecord('dea_native_recovery',$digest,$host);$this->requireNative($c);
            $at=TenantRows::stamp($this->clock->now());
            if (DB::table('dea_native_recovery')->where('token_digest',$digest)->whereNull('closed_at')->update(['closed_at'=>$at])!==1) throw new ContextDenied();
            foreach (['dea_player_sessions','dea_player_enrollments','dea_native_recovery'] as $table) DB::table($table)->where('tenant_id',$c['tenant_id'])->where('membership_id',$c['membership_id'])->whereNull('closed_at')->update(['closed_at'=>$at]);
            unset($c['token_digest']);
            return $this->mint('dea_player_sessions',$c,30);
        },3);
    }
    public function nativeTurnCatalog(string $host,#[SensitiveParameter] string $session): array
    {
        $this->nativeGate();
        return $this->authorized($host,$session,function(array $c): array {
            $this->requireNative($c);
            $out=app(NativeTurnRuns::class)->catalog();
            if (config('dea-game-catalog.fixture_enabled')===true) $out['contracts']=array_values(array_filter($out['contracts'],fn($v)=>app(DatabaseTenantGameCatalog::class)->permits(new TenantId($c['tenant_id']),$c['tenant_revision'],$v['game_id'],false)));
            return $out;
        });
    }
    public function nativeTurnStart(string $host,#[SensitiveParameter] string $session,string $game,bool $gameplay,string $request): array
    {
        $this->nativeGate();$this->uuid($request);
        return $this->authorized($host,$session,function(array $c) use ($game,$gameplay,$request): array {
            $this->requireNative($c);
            return app(NativeTurnRuns::class)->start($c,$game,$gameplay,$request);
        });
    }
    public function nativeTurnComplete(string $host,#[SensitiveParameter] string $session,string $run,int $ticks,string $kind,array $proof): array
    {
        $this->nativeGate();$this->uuid($run);
        return $this->authorized($host,$session,function(array $c) use ($run,$ticks,$kind,$proof): array {
            $this->requireNative($c);
            return app(NativeTurnRuns::class)->complete($c,$run,$ticks,$kind,$proof);
        });
    }
    public function nativeStart(string $host,#[SensitiveParameter] string $session,string $competition,string $request,string $character,int $width): array
    {
        $this->nativeGate();$this->uuid($competition);$this->uuid($request);
        return $this->authorized($host,$session,function(array $c) use ($competition,$request,$character,$width): array {
            $this->requireNative($c);
            return app(NativeGameRuns::class)->start($c,$competition,$request,$character,$width);
        });
    }
    public function nativeRanking(string $host,#[SensitiveParameter] string $session,string $competition): array
    {
        $this->nativeGate();$this->uuid($competition);
        return $this->authorized($host,$session,function(array $c) use ($competition): array {
            $this->requireNative($c);
            return app(NativeSettlement::class)->playerRanking($c,$competition);
        });
    }
    public function nativeCatalog(string $host,#[SensitiveParameter] string $session): array
    {
        $this->nativeGate();
        return $this->authorized($host,$session,function(array $c): array {
            $this->requireNative($c);
            if (config('dea-game-catalog.fixture_enabled')===true && !app(DatabaseTenantGameCatalog::class)->permits(new TenantId($c['tenant_id']),$c['tenant_revision'],'dino-run',true)) return ['games'=>[],'competitions'=>[],'production_authorized'=>false];
            $at=TenantRows::stamp($this->clock->now());
            $version=app(\App\Services\Arcade\RunnerReplayVerifier::class)->versionAt($this->clock->now());
            $rows=DB::table('dea_competitions')->where('tenant_id',$c['tenant_id'])->where('tenant_revision',$c['tenant_revision'])->where('game_id','dino-run')->where('state','open')->where('rules_version',$version)->where('starts_at','<=',$at)->where('ends_at','>',$at)->where('reserved_minor',0)->orderBy('id')->limit(101)->get(['id','game_id','rules_version','starts_at','ends_at','currency']);
            if ($rows->count()>100) throw new ContextDenied();
            $out=[];
            foreach ($rows as $row) {
                $key=['tenant_id'=>$c['tenant_id'],'competition_id'=>$row->id];
                if (DB::table('dea_competition_scores')->where($key)->exists() || DB::table('dea_competition_reservations')->where($key)->exists()) continue;
                $out[]=(array)$row;
            }
            return ['games'=>['dino-run'],'competitions'=>$out,'production_authorized'=>false];
        });
    }
    public function nativeCoupons(string $host,#[SensitiveParameter] string $session): array
    {
        $this->nativeGate();
        return $this->authorized($host,$session,function(array $c): array {
            $this->requireNative($c);
            return app(NativeSettlement::class)->ownCoupons($c);
        });
    }
    public function nativeComplete(string $host,#[SensitiveParameter] string $session,string $run,int $ticks,array $transitions): array
    {
        $this->nativeGate();$this->uuid($run);
        return $this->authorized($host,$session,function(array $c) use ($run,$ticks,$transitions): array {
            $this->requireNative($c);
            return app(NativeGameRuns::class)->complete($c,$run,$ticks,$transitions);
        });
    }
    public function revoke(string $host,#[SensitiveParameter] string $token): void
    {
        $this->authorized($host,$token,function(array $c): void {
            if (DB::table('dea_player_sessions')->where('token_digest',$c['token_digest'])->whereNull('closed_at')->update(['closed_at'=>TenantRows::stamp($this->clock->now())])!==1) throw new ContextDenied();
        });
    }
    private function branch(array $c,string $id): object
    {
        $this->uuid($id);
        $b=DB::table('dea_branches')->where('tenant_id',$c['tenant_id'])->where('id',$id)->where('state','active')->lockForUpdate()->first();
        if (!$b) throw new ContextDenied();
        return $b;
    }
    /** A trusted fixture issuer creates a one-time QR challenge for this exact session and branch. */
    public function issueQr(Scope $platform,TenantId $tenant,string $host,#[SensitiveParameter] string $session,string $branch): string
    {
        $platform->requirePlatform();
        return $this->authorized($host,$session,function(array $c) use ($tenant,$branch): string {
            if ($c['tenant_id']!==$tenant->value) throw new ContextDenied();
            $b=$this->branch($c,$branch);$secret=bin2hex(random_bytes(32));$at=$this->clock->now();
            DB::table('dea_player_qr_challenges')->where('session_digest',$c['token_digest'])->whereNull('consumed_at')->update(['consumed_at'=>TenantRows::stamp($at)]);
            DB::table('dea_player_qr_challenges')->insert(['token_digest'=>$this->digest($secret),'tenant_id'=>$c['tenant_id'],'membership_id'=>$c['membership_id'],'branch_id'=>$b->id,'tenant_revision'=>$c['tenant_revision'],'branch_revision'=>(int)$b->revision,'session_digest'=>$c['token_digest'],'issued_at'=>TenantRows::stamp($at),'expires_at'=>TenantRows::stamp($at->modify('+2 minutes')),'consumed_at'=>null]);
            return $secret;
        });
    }
    public function checkIn(string $host,#[SensitiveParameter] string $session,#[SensitiveParameter] string $qr): array
    {
        $digest=$this->digest($qr);
        return $this->authorized($host,$session,function(array $c) use ($digest): array {
            $q=DB::table('dea_player_qr_challenges')->where('tenant_id',$c['tenant_id'])->where('membership_id',$c['membership_id'])->where('session_digest',$c['token_digest'])->where('token_digest',$digest)->lockForUpdate()->first();
            if (!$q || $q->consumed_at!==null || (int)$q->tenant_revision!==$c['tenant_revision']) throw new ContextDenied();
            $b=$this->branch($c,$q->branch_id);$now=$this->clock->now();$issued=TenantRows::parseTimestamp($q->issued_at);$expires=TenantRows::parseTimestamp($q->expires_at);
            if ((int)$b->revision!==(int)$q->branch_revision || $issued>$now || $expires<=$now || $expires>$issued->modify('+2 minutes')) throw new ContextDenied();
            if (DB::table('dea_player_qr_challenges')->where('token_digest',$digest)->whereNull('consumed_at')->update(['consumed_at'=>TenantRows::stamp($now)])!==1) throw new ContextDenied();
            return ['branch_id'=>$b->id,'checked_in'=>true];
        });
    }
    /** A mapped legacy player sees only their own explicitly linked rewards; no coupon secret. */
    public function rewards(string $host,#[SensitiveParameter] string $session): array
    {
        return $this->authorized($host,$session,function(array $c): array {
            $link=DB::table('dea_competition_player_links')->where('tenant_id',$c['tenant_id'])->where('membership_id',$c['membership_id'])->lockForUpdate()->first();
            if (!$link || !preg_match('/\A[0-9a-f]{64}\z/D',$link->evidence_digest)) throw new ContextDenied();
            $rows=DB::table('arcade_coupons as coupon')->join('dea_cashier_coupon_links as own','own.coupon_id','=','coupon.id')
                ->join('dea_branches as branch',function($join){$join->on('branch.tenant_id','=','own.tenant_id')->on('branch.id','=','own.branch_id');})
                ->where('own.tenant_id',$c['tenant_id'])->where('coupon.player_id',$link->legacy_player_id)->where('branch.state','active')
                ->orderBy('coupon.id')->limit(101)->lockForUpdate()->get(['coupon.id','coupon.status','coupon.currency','coupon.discount_percent','coupon.expires_at','own.evidence_digest']);
            if ($rows->count()>100) throw new ContextDenied();
            return $rows->map(function($row){
                if (!preg_match('/\A[0-9a-f]{64}\z/D',$row->evidence_digest)) throw new ContextDenied();
                return ['id'=>(int)$row->id,'status'=>$row->status,'currency'=>$row->currency,'discount_percent'=>(int)$row->discount_percent,'expires_at'=>$row->expires_at];
            })->all();
        });
    }
    /** Accept only a previously server-verified, explicitly mapped source run; never a client score. */
    public function submitVerifiedRun(string $host,#[SensitiveParameter] string $session,string $competition,string $run): array
    {
        $this->uuid($competition);$this->uuid($run);
        return $this->authorized($host,$session,function(array $c) use ($competition,$run): array {
            $calendar=DB::table('dea_competitions')->where('tenant_id',$c['tenant_id'])->where('id',$competition)->where('tenant_revision',$c['tenant_revision'])->lockForUpdate()->first();
            if (!$calendar || $calendar->state!=='open' || DB::table('dea_native_calendars')->where(['tenant_id'=>$c['tenant_id'],'competition_id'=>$competition])->exists()) throw new ContextDenied();
            $link=DB::table('dea_competition_player_links')->where('tenant_id',$c['tenant_id'])->where('membership_id',$c['membership_id'])->lockForUpdate()->first();
            if (!$link || !preg_match('/\A[0-9a-f]{64}\z/D',$link->evidence_digest)) throw new ContextDenied();
            $r=DB::table('arcade_runs')->where('id',$run)->where('player_id',$link->legacy_player_id)->where('status','verified')->lockForUpdate()->first();
            if (!$r || $r->game_id!==$calendar->game_id || $r->rules_version!==$calendar->rules_version || !$r->completed_at || !is_string($r->replay_hash) || !preg_match('/\A[0-9a-f]{64}\z/D',$r->replay_hash) || !DB::table('arcade_replays')->where('run_id',$run)->lockForUpdate()->first()) throw new ContextDenied();
            $start=\Carbon\CarbonImmutable::parse($r->started_at,'UTC');
            $end=\Carbon\CarbonImmutable::parse($r->completed_at,'UTC');
            $achieved=TenantRows::stamp($start);
            if ($achieved<$calendar->starts_at || $achieved>=$calendar->ends_at || $end<$start || $end>$this->clock->now() || (int)$r->score<0 || (int)$r->score>4294967295) throw new ContextDenied();
            $record=['tenant_id'=>$c['tenant_id'],'competition_id'=>$competition,'membership_id'=>$c['membership_id'],'run_id'=>$run,'score'=>(int)$r->score,'replay_hash'=>$r->replay_hash,'rules_version'=>$r->rules_version,'achieved_at'=>$achieved];
            $old=DB::table('dea_competition_scores')->where('run_id',$run)->lockForUpdate()->first();
            if ($old) {
                foreach ($record as $key=>$value) if ((string)$old->$key!==(string)$value) throw new ContextDenied();
                return ['run_id'=>$run,'score'=>$record['score'],'replay'=>true];
            }
            DB::table('dea_competition_scores')->insert($record);
            return ['run_id'=>$run,'score'=>$record['score'],'replay'=>false];
        });
    }
    /** Only own best score and anonymous ranks from the exact tenant calendar. */
    public function leaderboard(string $host,#[SensitiveParameter] string $session,string $competition): array
    {
        $this->uuid($competition);
        return $this->authorized($host,$session,function(array $c) use ($competition): array {
            $calendar=DB::table('dea_competitions')->where('tenant_id',$c['tenant_id'])->where('id',$competition)->where('tenant_revision',$c['tenant_revision'])->lockForUpdate()->first();
            if (!$calendar || $calendar->state!=='open' || DB::table('dea_native_calendars')->where(['tenant_id'=>$c['tenant_id'],'competition_id'=>$competition])->exists()) throw new ContextDenied();
            $rows=DB::table('dea_competition_scores as s')->join('dea_player_memberships as m',function($j){$j->on('m.tenant_id','=','s.tenant_id')->on('m.id','=','s.membership_id');})
                ->join('dea_identities as i','i.id','=','m.identity_id')->leftJoin('dea_competition_player_links as l',function($j){$j->on('l.tenant_id','=','s.tenant_id')->on('l.membership_id','=','s.membership_id');})
                ->leftJoin('arcade_runs as r','r.id','=','s.run_id')->leftJoin('arcade_replays as replay','replay.run_id','=','s.run_id')->where('s.tenant_id',$c['tenant_id'])->where('s.competition_id',$competition)
                ->where('m.state','active')->where('i.kind','player')->where('i.enabled',true)
                ->orderByDesc('s.score')->orderBy('s.achieved_at')->orderBy('s.membership_id')->orderBy('s.run_id')->limit(10001)->lockForUpdate()->get(['s.membership_id','s.score','s.rules_version','s.replay_hash','s.achieved_at','l.legacy_player_id','l.evidence_digest','r.player_id','r.status as run_status','r.game_id','r.rules_version as run_rules','r.score as run_score','r.replay_hash as run_hash','r.started_at','r.completed_at','replay.run_id as replay_id']);
            if ($rows->count()>10000) throw new ContextDenied();
            $seen=[];$top=[];$mine=null;
            foreach ($rows as $row) {
                if (!$row->legacy_player_id || !$row->player_id || $row->legacy_player_id!==$row->player_id || !is_string($row->evidence_digest) || !preg_match('/\A[0-9a-f]{64}\z/D',$row->evidence_digest) || $row->run_status!=='verified' || !$row->replay_id || !$row->completed_at || $row->game_id!==$calendar->game_id || $row->rules_version!==$calendar->rules_version || $row->run_rules!==$row->rules_version || (int)$row->run_score!==(int)$row->score || !is_string($row->replay_hash) || !preg_match('/\A[0-9a-f]{64}\z/D',$row->replay_hash) || $row->run_hash!==$row->replay_hash || TenantRows::stamp(\Carbon\CarbonImmutable::parse($row->started_at,'UTC'))!==$row->achieved_at || $row->achieved_at<$calendar->starts_at || $row->achieved_at>=$calendar->ends_at) throw new ContextDenied();
                if (isset($seen[$row->membership_id])) continue;
                $seen[$row->membership_id]=true;$rank=['rank'=>count($seen),'score'=>(int)$row->score];
                if ($row->membership_id===$c['membership_id']) $mine=$rank;
                if (count($top)<100) $top[]=$rank;
            }
            return ['top'=>$top,'mine'=>$mine];
        });
    }
}
