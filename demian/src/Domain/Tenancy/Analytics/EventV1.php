<?php
declare(strict_types=1);
namespace Domain\Tenancy\Analytics;

use DateTimeImmutable;
use DateTimeZone;
use DomainException;
use Domain\Shared\DomainEvent;

final readonly class EventV1 implements DomainEvent
{
    public const VERSION=1;
    public const RETENTION_DAYS=90;
    public const GAMES=['dino-run','open-world','after-hours','cafe-rush','cafe-critters','coffee-crash','cafe-drift'];
    public array $dimensions;
    public string $occurredAt;

    public static function contractId(): string {return 'tenancy.analytics.event.v1';}

    public function payload(): array
    {
        return ['schema_version'=>self::VERSION,'type'=>$this->type->value,'occurred_at'=>$this->occurredAt,'dimensions'=>$this->dimensions];
    }

    public function __construct(public EventType $type,DateTimeImmutable $at,array $dimensions)
    {
        $keys=array_keys($dimensions);sort($keys);
        $expected=$type->dimensions();sort($expected);
        if ($keys!==$expected) throw new DomainException('Unexpected analytics dimensions.');
        if (isset($dimensions['game']) && !in_array($dimensions['game'],self::GAMES,true)) throw new DomainException('Unknown analytics game.');
        if (array_key_exists('game',$dimensions) && !is_string($dimensions['game'])) throw new DomainException('Invalid analytics game.');
        if (array_key_exists('winners',$dimensions) && (!is_int($dimensions['winners']) || $dimensions['winners']<0 || $dimensions['winners']>100)) throw new DomainException('Invalid analytics count.');
        if (array_key_exists('currency',$dimensions) && (!is_string($dimensions['currency']) || !preg_match('/\A[A-Z]{3}\z/D',$dimensions['currency']))) throw new DomainException('Invalid analytics currency.');
        if (array_key_exists('amount_minor',$dimensions) && (!is_int($dimensions['amount_minor']) || $dimensions['amount_minor']<1 || $dimensions['amount_minor']>1000000000000)) throw new DomainException('Invalid analytics amount.');
        ksort($dimensions);$this->dimensions=$dimensions;
        $this->occurredAt=$at->setTimezone(new DateTimeZone('UTC'))->format('Y-m-d\TH:i:s.u\Z');
    }
}
