import { CAFE_ENVIRONMENT_ID, CAFE_REFERENCE_ASSET_ROOT } from '../shared/cafe/CafeEnvironmentContract.js';
import { COMBAT_PREVIEW, BOSS_ARENA_ID } from '../combat/CombatPreview.js';

// Release gate: archived games remain in source, but cannot be launched.
export const GAME_CATALOG = Object.freeze([
    Object.freeze({
        id: 'open-world', title: 'OPEN WORLD', subtitle: 'کافهٔ دمیان',
        cover: 'assets/lobby/open-world.webp',
        description: 'قدم بزن، بپر و گوشه‌های کافه را کشف کن. پیشرفتت ذخیره می‌شود.',
        icon: '◫', phase: 8, status: 'available', available: true,
        orientation: 'any', accent: 'emerald',
        environment: CAFE_ENVIRONMENT_ID, environmentLocked: true, referenceAssets: CAFE_REFERENCE_ASSET_ROOT,
    }),
    Object.freeze({
        id: 'dino-run', title: 'DINO RUN', subtitle: 'مسیر هشت موج',
        cover: 'assets/lobby/dino-run.webp',
        description: 'با پرش دوم از شکاف‌های بلند رد شو، زیر تابلوها سر بخور و در هشت موج رکورد بزن.',
        icon: '↗', phase: 12, status: 'available', available: true,
        orientation: 'any', accent: 'amber',
        environment: CAFE_ENVIRONMENT_ID, environmentLocked: true, referenceAssets: CAFE_REFERENCE_ASSET_ROOT,
    }),
    Object.freeze({
        id: 'after-hours', title: 'AFTER HOURS', subtitle: 'خاموشی کافه',
        cover: 'assets/lobby/after-hours.webp',
        description: 'دو کارت شیفت، سه مدار و یک سایه. برق خروج را وصل کن و پیش از خاموشی فرار کن.',
        icon: 'ϟ', phase: 15, status: 'available', available: true,
        orientation: 'any', accent: 'violet',
        environment: CAFE_ENVIRONMENT_ID, environmentLocked: true, referenceAssets: CAFE_REFERENCE_ASSET_ROOT,
    }),
    Object.freeze({
        id: 'cafe-rush', title: 'CAFÉ RUSH', subtitle: 'سفارش آخر',
        cover: 'assets/lobby/cafe-rush.webp',
        description: 'سفارش را آماده کن، سینی را سالم برسان و شیفت شلوغ کافه را در دو دقیقه جمع کن.',
        icon: '▤', phase: 16, status: 'available', available: true,
        orientation: 'any', accent: 'pink',
        environment: CAFE_ENVIRONMENT_ID, environmentLocked: true, referenceAssets: CAFE_REFERENCE_ASSET_ROOT,
    }),
    Object.freeze({
        id: 'cafe-critters', title: 'CAFÉ CRITTERS', subtitle: 'مهمان‌های ریز کافه',
        cover: 'assets/lobby/cafe-critters.webp',
        description: 'با هلیا و خرگوش سرنخ‌ها را بخوان، میز کنار پنجره را بچین و دفترچهٔ هشت مهمان را کامل کن.',
        icon: '✦', phase: 17, status: 'available', available: true,
        orientation: 'any', accent: 'sage',
        environment: CAFE_ENVIRONMENT_ID, environmentLocked: true, referenceAssets: CAFE_REFERENCE_ASSET_ROOT,
    }),
    Object.freeze({
        id: 'coffee-crash', title: 'COFFEE CRASH', subtitle: 'جورچین قهوه',
        cover: 'assets/lobby/coffee-crash.webp',
        description: 'خوراکی‌ها را جابه‌جا کن، ترکیب ویژه بساز و سفارش‌های سه مرحلهٔ هر هفته را آماده کن.',
        icon: '✧', phase: 18, status: 'available', available: true,
        orientation: 'any', accent: 'coffee',
        environment: CAFE_ENVIRONMENT_ID, environmentLocked: true, referenceAssets: CAFE_REFERENCE_ASSET_ROOT,
    }),
    Object.freeze({
        id: 'cafe-drift', title: 'CAFÉ DRIFT', subtitle: 'دریفت سینی',
        cover: 'assets/lobby/cafe-drift.webp',
        description: 'با یک انگشت سینی را هدایت کن، از کنار صندلی‌ها جاخالی بده و رکورد هفتگی بزن.',
        icon: '◈', phase: 19, status: 'available', available: true,
        orientation: 'any', accent: 'coffee',
        environment: CAFE_ENVIRONMENT_ID, environmentLocked: true, referenceAssets: CAFE_REFERENCE_ASSET_ROOT,
    }),
    ...(COMBAT_PREVIEW ? [Object.freeze({
        id: BOSS_ARENA_ID, title: 'BOSS ARENA', subtitle: 'نگهبان کوکی',
        cover: 'assets/lobby/boss-arena.webp',
        description: 'حرکت نگهبان کوکی را بخوان، از ضربه‌اش جاخالی بده و در فرصت بعدی حمله کن. برای چالش بعدی، نبرد را بدون آسیب تمام کن.',
        icon: '◈', status: 'preview', available: true, orientation: 'any', accent: 'copper',
        environment: CAFE_ENVIRONMENT_ID, environmentLocked: true, referenceAssets: CAFE_REFERENCE_ASSET_ROOT,
    })] : []),
]);

export function findGameCatalogEntry(gameId) {
    return GAME_CATALOG.find((game) => game.id === gameId) ?? null;
}

export function coverPreview(game) {
    return game.cover === `assets/lobby/${game.id}.webp` ? `assets/lobby/${game.id}-preview.webp` : null;
}
