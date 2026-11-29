import { INGREDIENTS } from './CoffeeCrashData.js';

export function ingredientArt(type) {
    if (type !== 4) return `<span class="coffee-cup coffee-cup--${INGREDIENTS[type].id}" aria-hidden="true"></span>`;
    return `<svg viewBox="0 0 80 80" aria-hidden="true" focusable="false"><ellipse cx="40" cy="69" rx="32" ry="5" fill="#654126" opacity=".12"/>
           <path d="M8 55Q10 36 25 33L29 24Q40 18 51 26L56 35Q72 39 73 57L63 62L54 56Q40 64 26 56L17 63Z" fill="#c7792b" stroke="#8e4c25" stroke-width="2"/>
           <path d="M12 52Q18 36 26 38L29 49L19 57ZM29 28Q38 22 43 25L41 53L29 50ZM45 26L51 31L55 50L44 54ZM57 39Q67 42 69 54L61 56Z" fill="#efb85f"/>
           <path d="M30 30L33 47M47 31L50 47M19 42L22 49M61 45L64 50" stroke="#ffe1a0" stroke-width="2" stroke-linecap="round"/></svg>`;
}
