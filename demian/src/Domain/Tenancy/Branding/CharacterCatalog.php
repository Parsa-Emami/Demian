<?php
declare(strict_types=1);
namespace Domain\Tenancy\Branding;
use DomainException;

/** Ordered showcase only; never a gameplay permission or a character definition. */
final readonly class CharacterCatalog
{
    public const LIMIT=8;
    public array $slugs;
    public function __construct(array $slugs,array $installed)
    {
        if (!array_is_list($slugs) || count($slugs)>self::LIMIT) throw new DomainException('Invalid catalog.');
        $seen=[];
        foreach ($slugs as $slug) {
            if (!is_string($slug) || !preg_match('/\A[a-z][a-z0-9-]{0,31}\z/D',$slug) || !in_array($slug,$installed,true) || isset($seen[$slug])) throw new DomainException('Invalid character.');
            $seen[$slug]=true;
        }
        $this->slugs=$slugs;
    }
}
