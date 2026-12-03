export function applyStatusEffect(fighter, effect, tick) {
    const current = statusEffect(fighter, effect.id, tick);
    const expiresAt = Math.max(current?.expiresAt ?? 0, tick + effect.durationTicks);
    fighter.effects[effect.id] = { effect, expiresAt };
    return expiresAt;
}

export function expireStatusEffects(fighter, tick) {
    for (const [id, state] of Object.entries(fighter.effects)) {
        if (state.expiresAt <= tick) delete fighter.effects[id];
    }
}

export function statusEffect(fighter, id, tick) {
    const active = fighter.effects?.[id];
    return active && tick < active.expiresAt ? active : null;
}

export function activeStatusEffects(fighter, tick) {
    return Object.values(fighter.effects ?? {}).filter(state => state.expiresAt > tick);
}

export function staminaRecovery(fighter, tick) {
    if (!fighter.effects) return 1;
    const active = activeStatusEffects(fighter, tick);
    if (active.some(({ effect }) => effect.blocksStaminaRecovery)) return 0;
    return 1 + active.reduce((bonus, { effect }) => bonus + (effect.additionalStamina ?? 0), 0);
}

export function exposedDamage(fighter, damage, tick) {
    if (!fighter.effects) return damage;
    const bonus = activeStatusEffects(fighter, tick).reduce((sum, { effect }) => sum + (effect.additionalDamagePercent ?? 0), 0);
    return damage + Math.floor(damage * bonus / 100);
}
