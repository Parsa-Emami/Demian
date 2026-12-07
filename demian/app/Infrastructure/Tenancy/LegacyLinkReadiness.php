<?php
declare(strict_types=1);
namespace App\Infrastructure\Tenancy;

use App\Application\Tenancy\ContextDenied;
use Domain\Tenancy\Scope;
use Illuminate\Support\Facades\DB;

final class LegacyLinkReadiness
{
    private const LIMIT=10000;

    private static function digestValid(?string $value): bool
    {
        return $value!==null && preg_match('/\A[0-9a-f]{64}\z/D',$value)===1;
    }
    private static function bounded($query): array
    {
        $rows=$query->limit(self::LIMIT+1)->get();
        if ($rows->count()>self::LIMIT) throw new ContextDenied();
        return $rows->all();
    }
    private static function money(array &$totals,string $currency,string $field,mixed $value): void
    {
        if (!preg_match('/\A[A-Z]{3}\z/D',$currency) || (!is_int($value) && !is_string($value)) || !preg_match('/\A[0-9]+\z/D',(string)$value)) throw new ContextDenied();
        $totals[$currency][$field]=LegacySourceInventory::add($totals[$currency][$field]??'0',(string)$value);
    }

    /** Fixture/frozen-restored-copy diagnostics only. Not ownership approval, cutover or a financial statement. */
    public function inspect(Scope $platform): array
    {
        $platform->requirePlatform();
        if (!app()->environment('testing') || config('dea-player-boundary.fixture_enabled')!==true) throw new ContextDenied();
        return DB::transaction(function (): array {
            $issues=['player_unmapped'=>0,'player_invalid'=>0,'coupon_unmapped'=>0,'coupon_owner_conflict'=>0,'coupon_terms_invalid'=>0,'receipt_unmapped'=>0,'receipt_owner_conflict'=>0,'receipt_amount_invalid'=>0,'redeemed_without_single_receipt'=>0];
            $totals=[];$players=[];$coupons=[];$receiptCounts=[];
            foreach (self::bounded(DB::table('arcade_players as p')
                ->leftJoin('dea_competition_player_links as l','l.legacy_player_id','=','p.id')
                ->leftJoin('dea_player_memberships as m',function($j){$j->on('m.tenant_id','=','l.tenant_id')->on('m.id','=','l.membership_id');})
                ->leftJoin('dea_identities as i','i.id','=','m.identity_id')
                ->orderBy('p.id')->select('p.id','l.tenant_id','l.evidence_digest','m.id as member','i.kind')) as $p) {
                if ($p->tenant_id===null) {$issues['player_unmapped']++;continue;}
                if ($p->member===null || $p->kind!=='player' || !self::digestValid($p->evidence_digest)) {$issues['player_invalid']++;continue;}
                $players[$p->id]=$p->tenant_id;
            }
            foreach (self::bounded(DB::table('arcade_coupons as c')
                ->leftJoin('dea_cashier_coupon_links as l','l.coupon_id','=','c.id')
                ->leftJoin('dea_cashier_branch_links as b',function($j){$j->on('b.tenant_id','=','l.tenant_id')->on('b.branch_id','=','l.branch_id');})
                ->orderBy('c.id')->select('c.id','c.player_id','c.status','c.currency','c.min_order_minor','c.max_discount_minor','c.discount_percent','l.tenant_id','l.branch_id','l.evidence_digest','b.legacy_branch','b.evidence_digest as branch_evidence')) as $c) {
                if ($c->tenant_id===null) $issues['coupon_unmapped']++;
                elseif (($players[$c->player_id]??null)!==$c->tenant_id || $c->legacy_branch===null || !self::digestValid($c->evidence_digest) || !self::digestValid($c->branch_evidence)) $issues['coupon_owner_conflict']++;
                if (!is_string($c->currency) || !preg_match('/\A[A-Z]{3}\z/D',$c->currency) || (int)$c->min_order_minor<1 || (int)$c->max_discount_minor<1 || (int)$c->discount_percent<1 || (int)$c->discount_percent>30) $issues['coupon_terms_invalid']++;
                elseif ($c->status==='issued') self::money($totals,$c->currency,'issued_cap_minor',$c->max_discount_minor);
                $coupons[(string)$c->id]=$c;
            }
            foreach (self::bounded(DB::table('arcade_coupon_redemptions as r')
                ->leftJoin('dea_cashier_receipt_links as l','l.receipt_id','=','r.id')
                ->leftJoin('dea_cashier_membership_links as m',function($j){$j->on('m.tenant_id','=','l.tenant_id')->on('m.membership_id','=','l.membership_id')->on('m.branch_id','=','l.branch_id');})
                ->orderBy('r.id')->select('r.id','r.coupon_id','r.cashier_id','r.branch_id as legacy_branch','r.channel','r.currency','r.subtotal_minor','r.discount_minor','l.tenant_id','l.branch_id','l.coupon_id as linked_coupon_id','m.legacy_cashier_id','m.evidence_digest')) as $r) {
                $key=(string)$r->coupon_id;$c=$coupons[$key]??null;$receiptCounts[$key]=($receiptCounts[$key]??0)+1;
                if ($r->tenant_id===null) $issues['receipt_unmapped']++;
                elseif (!$c || $c->tenant_id!==$r->tenant_id || $c->branch_id!==$r->branch_id || $c->legacy_branch!==$r->legacy_branch || (string)$r->linked_coupon_id!==$key || $r->legacy_cashier_id===null || (string)$r->legacy_cashier_id!==(string)$r->cashier_id || !self::digestValid($r->evidence_digest) || $r->channel!=='in_cafe') $issues['receipt_owner_conflict']++;
                if (!$c || $c->status!=='redeemed' || $c->currency!==$r->currency || !is_string($r->currency) || !preg_match('/\A[A-Z]{3}\z/D',$r->currency) || (int)$r->subtotal_minor<1 || (int)$r->discount_minor<1 || (int)$r->discount_minor>(int)$r->subtotal_minor || (int)$r->discount_minor>(int)$c->max_discount_minor) $issues['receipt_amount_invalid']++;
                else {
                    self::money($totals,$r->currency,'receipt_subtotal_minor',$r->subtotal_minor);
                    self::money($totals,$r->currency,'receipt_discount_minor',$r->discount_minor);
                }
            }
            foreach ($coupons as $key=>$c) if ($c->status==='redeemed' && ($receiptCounts[$key]??0)!==1) $issues['redeemed_without_single_receipt']++;
            ksort($totals);foreach ($totals as &$v) ksort($v);unset($v);
            return ['status'=>array_sum($issues)===0?'no_listed_conflicts':'blocked','issues'=>$issues,'diagnostic_totals_by_currency'=>$totals,'production_authorized'=>false,'ownership_approved'=>false];
        });
    }
}
