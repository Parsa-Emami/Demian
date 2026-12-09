<?php
declare(strict_types=1);
namespace App\Application\Tenancy\Pos;

use DateTimeImmutable;
use DateTimeZone;
use DomainException;

final readonly class PosEventV1
{
    public function __construct(public string $eventId,public string $receiptId,public int $sequence,public string $kind,public string $currency,public int $grossMinor,public int $discountMinor,public int $adjustmentMinor,public string $occurredAt,public ?string $nativeReceiptId)
    {
        foreach ([$eventId,$receiptId] as $id) if (!preg_match('/\A[a-zA-Z0-9_-]{1,80}\z/D',$id)) throw new DomainException('Invalid POS identifier.');
        $date=DateTimeImmutable::createFromFormat('!Y-m-d\TH:i:s.u\Z',$occurredAt,new DateTimeZone('UTC'));
        if (!$date || $date->format('Y-m-d\TH:i:s.u\Z')!==$occurredAt || !preg_match('/\A[A-Z]{3}\z/D',$currency) || $sequence<1 || $sequence>101 || !in_array($kind,['sale','refund','cancel'],true)) throw new DomainException('Invalid POS event.');
        foreach ([$grossMinor,$discountMinor,$adjustmentMinor] as $v) if ($v<0 || $v>1000000000000) throw new DomainException('Invalid POS amount.');
        if ($kind==='sale') {
            if ($sequence!==1 || $grossMinor<1 || $discountMinor>$grossMinor || $adjustmentMinor!==0 || ($nativeReceiptId!==null && ($discountMinor<1 || !preg_match('/\A[a-f0-9]{8}-[a-f0-9]{4}-[47][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}\z/D',$nativeReceiptId)))) throw new DomainException('Invalid POS sale.');
        } elseif ($sequence===1 || $grossMinor!==0 || $discountMinor!==0 || $adjustmentMinor<1 || $nativeReceiptId!==null) throw new DomainException('Invalid POS adjustment.');
    }

    public function payload(): array
    {
        return ['schema_version'=>1,'event_id'=>$this->eventId,'receipt_id'=>$this->receiptId,'sequence'=>$this->sequence,'kind'=>$this->kind,'currency'=>$this->currency,'gross_minor'=>$this->grossMinor,'discount_minor'=>$this->discountMinor,'adjustment_minor'=>$this->adjustmentMinor,'occurred_at'=>$this->occurredAt,'native_receipt_id'=>$this->nativeReceiptId];
    }
}
