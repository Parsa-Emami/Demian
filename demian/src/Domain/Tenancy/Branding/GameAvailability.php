<?php
declare(strict_types=1);
namespace Domain\Tenancy\Branding;
use DomainException;

final readonly class GameAvailability
{
    public const GAMES=['open-world','dino-run','after-hours','cafe-rush','cafe-critters','coffee-crash','cafe-drift'];
    public array $games;
    public function __construct(array $games)
    {
        if (!array_is_list($games) || count($games)>count(self::GAMES)) throw new DomainException('Invalid game availability.');
        $seen=[];
        foreach ($games as $game) {
            if (!is_string($game) || !in_array($game,self::GAMES,true) || isset($seen[$game])) throw new DomainException('Invalid game.');
            $seen[$game]=true;
        }
        $this->games=$games;
    }
}
