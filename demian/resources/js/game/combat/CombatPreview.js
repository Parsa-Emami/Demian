export const COMBAT_PREVIEW = typeof import.meta.env !== 'undefined' && import.meta.env.VITE_DEMIAN_COMBAT_PREVIEW === '1';
export const BOSS_ARENA_ID = 'boss-arena';
export const BOSS_ARENA_MODULE = 'resources/js/game/games/boss-arena/BossArenaGame.js';

const root = 'assets/combat/boss-arena/';
export const BOSS_ARENA_ART = Object.freeze({
    court: root + 'court-v1.webp',
    rooms: root + 'rooms-v1.jpg',
    background: root + 'foundry-v1.webp',
    atlas: root + 'guardian-left-v2.json',
    sprites: root + 'guardian-left-v2.webp',
    rightAtlas: root + 'guardian-right-v2.json',
    rightSprites: root + 'guardian-right-v2.webp',
});
