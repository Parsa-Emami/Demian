import { COMBAT_TICK_RATE, PLAYER } from './CombatRules.js';
import { ATTACK_CLIPS, REFERENCE_CLIPS, REFERENCE_HURTBOX, REFERENCE_TRANSITIONS } from './CombatReferenceContract.js';
import { combatSkillFrameTiming, combatSkillRules, moveTicks } from './CombatSkillRegistry.js';
import { ROSTER_TIMING } from './CombatRosterPose.js';

export function combatClipWindows(version) {
    const rules = combatSkillRules(version);
    const moves = new Map(Object.values(rules.moves).map(move => [move.animation?.clip ?? ATTACK_CLIPS[move.id],move]));
    return Object.fromEntries(Object.entries(ROSTER_TIMING).map(([id, timing]) => {
        const move = moves.get(id);
        const contract = REFERENCE_CLIPS[id] ?? REFERENCE_CLIPS.jump;
        const { offset=0, durations, ticks, loop } = move?.animation
            ? combatSkillFrameTiming(move,rules.charge) : timing;
        const gameplay = move ? 'enabled' : contract.gameplay;
        const hitboxTimeline = move ? [{from:move.windup, until:move.windup+move.active,
            origin:move.id==='air'?'air-clearance':'ground-clearance', reach:move.reach, height:move.height}] : [];
        const eventTimeline = move ? [{tick:0,event:'swing'}, {tick:move.windup,event:'slash'}] : contract.eventTimeline;
        const cancelWindows = (rules.cancels[move?.id] ?? []).map(window=>({...window,bufferTicks:PLAYER.bufferTicks}));
        if (move && ticks!==moveTicks(move)) throw new Error('Combat animation duration mismatch '+id);
        return [id,{
            animationId:id, gameplay, rulesVersion:version, tickRate:COMBAT_TICK_RATE,
            frameCount:timing.durations.length, frameDurations:durations, offset, ticks, loop,
            ...(move?.id==='charged' ? {preview:rules.charge} : {}),
            hitboxTimeline, eventTimeline, cancelWindows,
            hurtboxTimeline:gameplay==='enabled'?[{from:0,until:ticks,...REFERENCE_HURTBOX}]:[],
            invulnerabilityWindows:contract.invulnerabilityWindows ?? [],
            transitionRules:REFERENCE_TRANSITIONS.filter(t=>t.from===id),
            rootMotion:'simulation',
        }];
    }));
}
