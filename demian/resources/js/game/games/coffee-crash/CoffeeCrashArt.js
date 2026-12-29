import { INGREDIENTS } from './CoffeeCrashData.js';

const pastry = `<svg viewBox="0 0 80 80" aria-hidden="true" focusable="false">
    <ellipse cx="42" cy="65" rx="31" ry="6" fill="#6f3721" opacity=".19"/>
    <path d="M4 57Q8 40 15 38Q18 27 27 27Q29 18 40 18T54 27Q64 27 67 39Q75 43 76 58L71 65Q63 65 56 57Q48 59 40 55Q31 60 24 56Q14 66 8 64Z" fill="#8c3d1c" stroke="#612d1a" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M6 58Q7 46 16 40L24 52Q12 65 8 61ZM74 57Q71 44 65 42L57 52Q68 65 72 61Z" fill="#d87928"/>
    <path d="M13 45Q16 30 26 29L34 54Q24 56 13 45ZM67 46Q65 31 54 29L46 54Q58 56 67 46Z" fill="#e79030"/>
    <path d="M24 31Q26 20 39 20Q53 20 56 30L50 49Q41 56 30 49Z" fill="#c96220"/>
    <path d="M26 29Q30 20 44 22Q51 23 54 28L48 46Q40 51 32 46ZM16 42Q17 35 24 32L28 47Q23 48 16 42ZM57 32Q62 34 64 43L54 48Z" fill="#ffbf54"/>
    <path d="M29 28Q38 23 50 27L48 32Q39 29 31 33ZM17 39L23 34L25 40L18 43Z" fill="#ffe59a"/>
    <path d="M26 30L31 49M54 29L49 49M13 45L23 54M67 46L57 54M36 45Q41 47 46 44M8 56L15 59M66 58L72 55" stroke="#9d4919" stroke-width="2" fill="none" stroke-linecap="round"/>
    <path d="M12 47L10 51M19 36L22 34M32 27Q36 25 41 25M37 36L38 39M57 36L60 39M69 47L70 50" stroke="#fff2c4" stroke-width="2.5" fill="none" stroke-linecap="round"/>
</svg>`;

const pieces = INGREDIENTS.map(({ id }) => id === 'croissant' ? pastry
    : `<span class="coffee-cup coffee-cup--${id}" aria-hidden="true"></span>`);

export function ingredientArt(type) {
    return pieces[type];
}
