<?php
declare(strict_types=1);
namespace Tests\Support;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Domain\Shared\Clock;
use App\Infrastructure\Tenancy\DatabaseTenantCompetitions;

final class Dea23Fixture
{
    public static function player($p,int $n): array
    {
        $identity=Dea21Fixture::id(5,$n);$member=Dea21Fixture::id(6,$n);$legacy=Dea21Fixture::id(7,$n);
        DB::table('dea_identities')->insert(['id'=>$identity,'kind'=>'player','login'=>null,'password_hash'=>null,'enabled'=>true,'revision'=>1]);
        DB::table('dea_player_memberships')->insert(['tenant_id'=>$p->tenantId->value,'id'=>$member,'identity_id'=>$identity,'state'=>'active']);
        DB::table('arcade_players')->insert(['id'=>$legacy,'display_name'=>'Synthetic competitor','token_hash'=>hash('sha256',$legacy),'created_at'=>now(),'updated_at'=>now()]);
        DB::table('dea_competition_player_links')->insert(['tenant_id'=>$p->tenantId->value,'membership_id'=>$member,'legacy_player_id'=>$legacy,'evidence_digest'=>str_repeat('a',64)]);
        return [$member,$legacy];
    }

    public static function run(string $player,int $score,string $rules='fixture-v1',string $status='verified'): string
    {
        $id=(string)Str::uuid();$started=app(Clock::class)->now()->modify('-2 days')->format('Y-m-d H:i:s');
        DB::table('arcade_runs')->insert(['id'=>$id,'player_id'=>$player,'request_id'=>(string)Str::uuid(),'game_id'=>'dino-run','rules_version'=>$rules,'character_slug'=>'darya','seed'=>1,'track_width'=>420,'status'=>$status,'score'=>$score,'replay_hash'=>hash('sha256',$id),'started_at'=>$started,'expires_at'=>$started,'completed_at'=>$started,'created_at'=>now(),'updated_at'=>now()]);
        DB::table('arcade_replays')->insert(['run_id'=>$id,'transitions'=>'[]','created_at'=>now()]);
        return $id;
    }

    public static function calendar($p,string $owner,int $budget=1000): string
    {
        config(['demian-coupons.dea23_fixture_enabled'=>true]);
        $id=(string)Str::uuid();$now=app(Clock::class)->now();
        app(DatabaseTenantCompetitions::class)->create($p->host->value,$owner,$id,'dino-run','fixture-v1',$now->modify('-3 days'),$now->modify('-1 day'),'IRR',$budget,1000);
        return $id;
    }
}
