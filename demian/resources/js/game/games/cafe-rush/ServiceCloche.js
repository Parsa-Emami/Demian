import { lightTier } from '../../rendering2d/CityLight.js';
import { glint } from '../../rendering2d/CutGlass.js';
import { rallyOn } from '../../rendering2d/RallySettings.js';
import { RECIPES } from './CafeRushMap.js';

const shapes = {
    tray: ['#422135', 'M-25 -1Q0 -8 25 -1L21 5Q0 10 -21 5Z'],
    rim: ['#ffda88', 'M-23 -1Q0 -6 23 -1L21 2Q0 6 -21 2Z'],
    inlay: ['#1d5355', 'M-19 0Q0 -4 19 0Q0 4 -19 0Z'],
    cup: ['#fff0c8', 'M-11 -15H8V-13Q21 -14 14 -6Q12 -4 6 -5L3 -1H-6Q-11 -6 -11 -15M8 -11L7 -7Q17 -8 12 -11Z'],
    cake: ['#a85036', 'M-13 -2V-12L4 -17L13 -12V-2Z'],
    icing: ['#ffe8ab', 'M-13 -12L4 -17L13 -12L-11 -10ZM-13 -8L13 -9V-7L-13 -6Z'],
    lid: ['#422135', 'M-22 0Q-21 -17 -4 -21Q-8 -28 0 -28Q8 -28 4 -21Q21 -17 22 0Z'],
    copper: ['#d58437', 'M-20 -2Q-17 -20 0 -20Q17 -20 20 -2ZM-3 -26H3V-23H-3Z'],
    gold: ['#ffed9c', 'M-18 -5Q-14 -17 0 -18Q-9 -15 -10 -5ZM-19 -3H19V-1H-19Z'],
    shade: ['#934026', 'M7 -17Q17 -12 18 -5H11Z'],
};

function ink(ctx, name, color = shapes[name][0]) {
    const layer = shapes[name];
    layer[2] ??= new Path2D(layer[1]);
    ctx.fillStyle = color;
    ctx.fill(layer[2]);
}

function cup(ctx, color) {
    ink(ctx, 'cup');
    ctx.fillStyle = color;
    ctx.fillRect(-9, -15, 15, 3);
}

export function serviceCloche(ctx, x, y, unit, order, time, quality, reduced, cinema = false) {
    if (unit < 8 || lightTier(quality) || !globalThis.Path2D || !rallyOn('normals')) return;
    const dish = RECIPES[order.recipe];
    const ready = order.state === 'ready';
    const progress = reduced || !rallyOn('motion') ? 1 : Math.max(0, Math.min(1, (time - order.readyAt) * 3.6));
    const lift = ready ? 1 - (1 - progress) ** 3 : 0;
    const size = Math.min(42, Math.max(24, unit * 2.26)) / 50;
    ctx.save();
    ctx.translate(x, y - .12 * unit);
    ctx.scale(size, size);
    ink(ctx, 'tray');
    ink(ctx, 'rim');
    ink(ctx, 'inlay');
    if (dish.kind === 'cake') {
        ink(ctx, 'cake', dish.color);
        ink(ctx, 'icing');
    } else if (dish.kind === 'pair') {
        ctx.save();
        ctx.scale(.68, .8);
        ctx.translate(-13, 0);
        cup(ctx, RECIPES.tea.color);
        ctx.translate(24, 0);
        cup(ctx, RECIPES.espresso.color);
        ctx.restore();
    } else cup(ctx, dish.color);
    ctx.translate(18 * lift, -23 * lift);
    ctx.rotate(.64 * lift);
    ink(ctx, 'lid');
    ink(ctx, 'copper');
    ink(ctx, 'gold');
    ink(ctx, 'shade');
    if (cinema) {
        const still = reduced || !rallyOn('motion');
        const shine = still ? .65 : .45 + .22 * Math.cos(time * 2) + .28 * Math.sin(lift * Math.PI);
        glint(ctx, -12, -14, 9 + lift * 4, ready, shine);
    }
    ctx.restore();
}
