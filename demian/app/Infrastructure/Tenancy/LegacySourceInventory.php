<?php

declare(strict_types=1);

namespace App\Infrastructure\Tenancy;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use RuntimeException;
use SensitiveParameter;

final class LegacySourceInventory
{
    public const TABLES = [
        'arcade_anticheat_holds',
        'arcade_anticheat_observations',
        'arcade_cafe_tables',
        'arcade_cashier_admin_events',
        'arcade_cashier_requests',
        'arcade_cashier_staff',
        'arcade_cheat_appeals',
        'arcade_cheat_reports',
        'arcade_cheat_review_events',
        'arcade_commercial_pilots',
        'arcade_coupon_delivery_receipts',
        'arcade_coupon_dispute_events',
        'arcade_coupon_disputes',
        'arcade_coupon_events',
        'arcade_coupon_gifts',
        'arcade_coupon_redemptions',
        'arcade_coupon_reservations',
        'arcade_coupon_shop_requests',
        'arcade_coupons',
        'arcade_leaderboard_entries',
        'arcade_loyalty_xp',
        'arcade_mission_weeks',
        'arcade_personal_progress',
        'arcade_pilot_actions',
        'arcade_pilot_daily',
        'arcade_pilot_events',
        'arcade_pilot_lock',
        'arcade_player_phone_challenges',
        'arcade_players',
        'arcade_push_deliveries',
        'arcade_push_notices',
        'arcade_push_subscriptions',
        'arcade_quiet_claims',
        'arcade_quiet_hours_lock',
        'arcade_quiet_offers',
        'arcade_referral_awards',
        'arcade_referral_codes',
        'arcade_referral_costs',
        'arcade_referral_lock',
        'arcade_referrals',
        'arcade_replays',
        'arcade_reward_campaign_events',
        'arcade_reward_campaigns',
        'arcade_reward_import_batches',
        'arcade_reward_inventory',
        'arcade_runs',
        'arcade_skill_seasons',
        'arcade_skill_standings',
        'arcade_table_daily_launches',
        'arcade_table_inventory_lock',
        'arcade_table_launch_nonces',
        'arcade_weekly_award_coordinator',
        'arcade_weekly_award_finalizations',
        'arcade_weekly_fair_game_scores',
        'arcade_weekly_fair_policies',
        'arcade_weekly_fair_standings',
        'arcade_weekly_lifecycle_events',
        'arcade_weekly_periods',
        'arcade_weekly_results',
        'arcade_weekly_rule_locks',
        'arcade_weekly_settlement_events',
        'arcade_weekly_winners',
        'event_reward_claims',
        'event_sessions',
    ];

    public static function encode(mixed $value): string
    {
        return json_encode($value,JSON_THROW_ON_ERROR|JSON_UNESCAPED_SLASHES);
    }

    public static function primary(string $table): array
    {
        if (!in_array($table,self::TABLES,true)) throw new RuntimeException('Unapproved legacy table.');
        foreach (Schema::getIndexes($table) as $index) {
            if ($index['primary']===true && $index['columns']!==[]) return $index['columns'];
        }
        throw new RuntimeException('Legacy source has no stable primary key: '.$table);
    }

    public static function page(string $table,array $keys,?array $cursor,int $limit): array
    {
        if ($keys!==self::primary($table) || $limit<1 || $limit>500 || ($cursor!==null && array_keys($cursor)!==$keys)) throw new RuntimeException('Invalid legacy page request.');
        $query=DB::table($table);
        if ($cursor!==null) {
            $query->where(function ($outer) use ($keys,$cursor): void {
                foreach ($keys as $i=>$column) {
                    $outer->orWhere(function ($part) use ($keys,$cursor,$i,$column): void {
                        for ($j=0;$j<$i;$j++) $part->where($keys[$j],'=',$cursor[$keys[$j]]);
                        $part->where($column,'>',$cursor[$column]);
                    });
                }
            });
        }
        foreach ($keys as $column) $query->orderBy($column);
        return $query->limit($limit)->get()->all();
    }

    public static function cursor(object $row,array $keys): array
    {
        $cursor=[];
        foreach ($keys as $key) {
            $value=$row->{$key}??null;
            if (!is_int($value) && !is_string($value)) throw new RuntimeException('Unsupported legacy primary key.');
            $cursor[$key]=(string)$value;
        }
        return $cursor;
    }

    public static function digest(string $table,object $row,array $keys,#[SensitiveParameter] string $secret): array
    {
        if (strlen($secret)<32) throw new RuntimeException('Migration fingerprint key too short.');
        $values=(array)$row;ksort($values);
        foreach ($values as &$value) {
            if ($value!==null && !is_scalar($value)) throw new RuntimeException('Unsupported legacy column type.');
            $value=$value===null?null:base64_encode((string)$value);
        }
        unset($value);
        return [
            hash_hmac('sha256','key|'.$table.'|'.self::encode(self::cursor($row,$keys)),$secret),
            hash_hmac('sha256','row|'.$table.'|'.self::encode($values),$secret),
        ];
    }

    public static function chain(string $previous,string $key,string $row): string
    {
        return hash('sha256',$previous.$key.$row);
    }

    public static function add(string $left,string $right): string
    {
        if (!preg_match('/\A[0-9]+\z/D',$left) || !preg_match('/\A[0-9]+\z/D',$right)) throw new RuntimeException('Noninteger monetary value.');
        $i=strlen($left)-1;$j=strlen($right)-1;$carry=0;$sum='';
        while ($i>=0 || $j>=0 || $carry) {
            $n=($i>=0?(int)$left[$i--]:0)+($j>=0?(int)$right[$j--]:0)+$carry;
            $sum=($n%10).$sum;$carry=intdiv($n,10);
        }
        return ltrim($sum,'0')?:'0';
    }

    public static function financial(array $totals,object $row): array
    {
        foreach ((array)$row as $column=>$value) {
            if ($value===null || !preg_match('/_(minor|irr)$/D',$column,$match)) continue;
            $currency=$match[1]==='irr'?'IRR':($row->currency??'UNCLASSIFIED');
            if ($currency!=='UNCLASSIFIED' && !preg_match('/\A[A-Z]{3}\z/D',$currency)) throw new RuntimeException('Invalid legacy currency.');
            $key=$column.':'.$currency;
            $totals[$key]=self::add($totals[$key]??'0',(string)$value);
        }
        ksort($totals);
        return $totals;
    }

    public function scan(#[SensitiveParameter] string $secret): array
    {
        if (strlen($secret)<32) throw new RuntimeException('Migration fingerprint key too short.');
        $discovered=[];
        // In a multi-schema MySQL restore lab the root account can see both
        // source and restored copies. Inventory only the active connection's schema.
        $schema=DB::connection()->getDriverName()==='mysql'?DB::connection()->getDatabaseName():null;
        foreach (Schema::getTables($schema) as $entry) {
            $name=$entry['name'];
            if (str_starts_with($name,'arcade_') || str_starts_with($name,'event_')) $discovered[]=$name;
        }
        sort($discovered);
        if ($discovered!==self::TABLES) throw new RuntimeException('Legacy table inventory differs from approved registry.');
        $tables=[];
        foreach (self::TABLES as $table) {
            $keys=self::primary($table);$cursor=null;$count=0;$chain=str_repeat('0',64);$money=[];
            $schema=hash('sha256',self::encode([Schema::getColumns($table),Schema::getIndexes($table),Schema::getForeignKeys($table)]));
            do {
                $page=self::page($table,$keys,$cursor,250);
                foreach ($page as $row) {
                    [$key,$digest]=self::digest($table,$row,$keys,$secret);
                    $chain=self::chain($chain,$key,$digest);$count++;$money=self::financial($money,$row);
                    $cursor=self::cursor($row,$keys);
                }
            } while (count($page)===250);
            $tables[$table]=['primary'=>$keys,'schema'=>$schema,'count'=>$count,'chain'=>$chain,'money'=>$money];
        }
        return $tables;
    }
}
