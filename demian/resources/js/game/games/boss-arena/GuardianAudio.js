import FeedbackAudioEngine from '../../services/FeedbackAudioEngine.js';
import { BOSS_ARENA_ID } from '../../combat/CombatPreview.js';

const CUES = Object.freeze({
    opening: [146, 293, .34, .073, 'triangle', 350],
    escapement: [445, 330, .13, .11, 'triangle', 100],
    'boiler-slam': [116, 72, .31, .13, 'triangle', 100],
    ratchet: [291, 655, .19, .11, 'triangle', 100],
    governor: [650, 490, .24, .105, 'sine', 100],
    'steam-vent': [186, 815, .27, .09, 'sine', 100],
    flywheel: [472, 92, .23, .11, 'triangle', 100],
    'boss-contact': [165, 61, .11, .078, 'triangle', 100],
    swing: [310, 165, .11, .065, 'triangle', 75],
    'boss-hit': [195, 91, .13, .115, 'triangle', 80],
    'player-hit': [122, 64, .21, .11, 'triangle', 80],
    'perfect-parry': [820, 1530, .22, .09, 'sine', 100],
    parry: [560, 1030, .16, .08, 'triangle', 100],
    block: [355, 270, .10, .09, 'triangle', 100],
    'guard-break': [270, 95, .19, .10, 'triangle', 100],
    stagger: [320, 185, .2, .08, 'triangle', 100],
    phase: [490, 820, .34, .092, 'sine', 250],
    dodge: [160, 280, .08, .045, 'sine', 100],
    'charge-ready': [520, 670, .14, .065, 'triangle', 100],
    charged: [270, 125, .17, .095, 'triangle', 100],
    ultimate: [412, 104, .28, .10, 'triangle', 100],
    win: [524, 1047, .45, .09, 'sine', 250],
    loss: [220, 110, .40, .07, 'sine', 250],
});

const SCORE = [
    { bpm: 106, lead: [0, 7, 3, 7, 1, 8, 3, 7], bass: [-12, -12, -12, -5, -11, -11, -12, -5] },
    { bpm: 114, lead: [0, 7, 10, 7, 1, 8, 10, 13], bass: [-12, -5, -12, -2, -11, -4, -11, -2] },
    { bpm: 126, lead: [12, 13, 7, 10, 12, 15, 8, 7], bass: [-12, -11, -12, -5, -12, -9, -11, -5] },
];

const PHRASE_LENGTH = 8;
const hz = semitones => 146.832 * 2 ** (semitones / 12);

export function guardianMusicFrame(phase, step) {
    const { bpm, lead, bass } = SCORE[phase - 1];
    const index = step % PHRASE_LENGTH;
    return { beatSeconds: 60 / bpm, leadHz: hz(lead[index]), bassHz: hz(bass[index]), leadWave: 'triangle' };
}

export default class GuardianAudio extends FeedbackAudioEngine {
    constructor(options = {}) {
        super({
            ...options, cues: CUES,
            soundtrack: (gameId, step) => {
                if (gameId !== BOSS_ARENA_ID) return null;
                if (step % PHRASE_LENGTH === 0) this.musicPhase = this.phase;
                return guardianMusicFrame(this.musicPhase, step);
            },
        });
        this.phase = 1;
        this.musicPhase = 1;
    }

    start() {
        this.phase = 1;
        this.setGame(BOSS_ARENA_ID);
        this.play('opening');
    }

    react(events, model) {
        this.phase = model.boss.phase;
        const attack = model.boss.attack;
        if (attack && model.tick === attack.startedAt + attack.windup) this.play('boss-contact');
        for (const { type, pattern, move } of events) {
            if (type === 'telegraph') this.play(pattern);
            else if (type === 'swing' && (move === 'charged' || move === 'ultimate')) this.play(move);
            else this.play(type);
        }
    }
}
