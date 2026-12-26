import { Trial } from '../../resources/js/game/games/boss-arena/LanternTrial.js';
import { INPUT as key } from '../../resources/js/game/combat/CombatRules.js';

export function route(t) {
    if (t.clear) return t.clear >= 35 ? key.light : 0;
    if (!t.life && t.mode === Trial.Tower) {
        const base = t.grounded ? t.y : t.y - ((16-t.vy)*(17+t.vy))/2;
        const next = base >= 125 ? 2 : 1;
        const x = t.shelf(next) + (next === 2 ? 12 : 42);
        const axis = t.x < x-3 ? key.right : t.x > x+3 ? key.left : 0;
        return (t.grounded && Math.abs(t.x-x) <= 133 ? key.jump : 0) | axis;
    }
    if (!t.life) {
        const steam = [295,516].some(p => p-t.x <= 75 && p-t.x > 0);
        return key.right | (t.grounded && steam ? key.jump : 0);
    }
    if (t.duel()) {
        if (t.frost && Math.abs(t.x - t.frostX) <= 60) {
            const away = t.x > t.frostX || (t.x === t.frostX && t.frostX < 700);
            return (away ? key.right : key.left) | (t.y > 50 && t.vy < 0 && !t.floated ? key.jump : 0);
        }
        if (t.frost && (t.frostX-t.x)*(t.enemy-t.x)>0 && Math.abs(t.enemy-t.x)>64) return 0;
        if (t.followUp > 0 && t.followUp <= 3) return key.parry | key.guard;
        if (t.warning > 0 && t.warning <= 12 && (t.pattern === 4 || t.pattern === 5) && t.grounded) return key.jump;
        if (t.warning > 0 && t.warning <= 18 && !t.attack && t.grounded && t.pattern === 1) return t.warning === 9 ? key.jump : 0;
        if (t.warning > 4 && t.warning <= 24 && !t.attack && t.grounded) return 0;
        if (t.shots && Math.abs(t.bolt - t.x) < 55 && t.grounded) return key.jump;
        if (t.shots === 2 && Math.abs(t.second - t.x) < 40 && !t.grounded) return key.parry | key.guard;
    }
    if (t.warning && t.warning <= 4) return key.parry | key.guard;
    if (t.shots && Math.abs(t.bolt - t.x) < 52) return key.parry | key.guard;
    const d = t.nearest() - t.x;
    if (Math.abs(d)>64) return d>0?key.right:key.left;
    if (t.duel() && !t.attack && !t.hurt) {
        if (t.counter) return key.light;
        if (t.shield) return key.heavy;
        if (t.enemyY > 79 && t.grounded) return key.jump;
        if (t.y > t.enemyY + 58 && Math.abs(d)<=44) return key.light;
    }
    if (t.mode === Trial.Blade) return 0;
    if (t.mode === Trial.Titan && !t.counter && !(t.rest>22 && t.turn>0)) return 0;
    if (!t.attack && !t.hurt) return t.energy >= 40 && t.mode !== Trial.Duel && t.mode !== Trial.Soul ? key.special : key.light;
    return 0;
}
