<?php
declare(strict_types=1);
namespace Domain\Tenancy\Branding;
use DomainException;

/** Presentation only: never accepts a world, collider, ruleset or coordinates. */
final readonly class EnvironmentProfile
{
    public const DEFAULT=['schema'=>1,'palette'=>'reference','artwork'=>'reference'];
    public const PALETTES=['reference','amber','cool','sage'];
    public const ARTWORK=['reference','interior'];
    public array $values;
    public function __construct(array $v)
    {
        if (count($v)!==3 || array_diff_key($v,self::DEFAULT) || ($v['schema']??null)!==1 ||
            !in_array($v['palette']??null,self::PALETTES,true) || !in_array($v['artwork']??null,self::ARTWORK,true)) throw new DomainException('Invalid environment profile.');
        $this->values=array_replace(self::DEFAULT,$v);
    }
}
