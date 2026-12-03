export const COMBAT_PREVIEW = typeof import.meta.env !== 'undefined' && import.meta.env.VITE_DEMIAN_COMBAT_PREVIEW === '1';
export const BOSS_ARENA_ID = 'boss-arena';
export const BOSS_ARENA_MODULE = 'resources/js/game/games/boss-arena/BossArenaGame.js';

const root = 'assets/combat/boss-arena/';
export const BOSS_ARENA_ART = Object.freeze({
    background: root + 'foundry-v1.webp',
    atlas: root + 'guardian-v1.json',
    sprites: root + 'guardian-v1.webp',
});
