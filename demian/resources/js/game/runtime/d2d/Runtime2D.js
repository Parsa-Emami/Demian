export const SIMULATION_HZ = 60;

const spaces = Object.freeze({
    OPEN_WORLD: 'world',
    AFTER_HOURS: 'world',
    CAFE_RUSH: 'world',
    DINO_RUN: 'runner',
    CAFE_DRIFT: 'track',
    CAFE_CRITTERS: 'table',
    COFFEE_CRASH: 'grid',
    BOSS_ARENA: 'arena',
});

function actionsFor(context) {
    if (!context?.actions) throw new TypeError('Missing input actions');
    const actions = {};
    for (const name of Object.keys(context.axes ?? {})) actions[name] = 'axis';
    for (const [name, { mode }] of Object.entries(context.actions)) {
        if (Object.hasOwn(actions, name) || !['press', 'hold', 'release'].includes(mode)) {
            throw new TypeError('Invalid input action ' + name);
        }
        actions[name] = mode;
    }
    return Object.freeze(actions);
}

function semanticInput(actions, source) {
    const input = {};
    for (const name in actions) {
        const value = source?.[name];
        input[name] = actions[name] === 'axis'
            ? Number.isFinite(value) ? Math.min(1, Math.max(-1, value)) : 0
            : value === true;
    }
    return input;
}

export class Runtime2D {
    #profiles = new Map();
    #overlays;
    #current = null;
    #sequence = 0;
    #lastFrame = 0;

    constructor(definitions, contexts, renderer) {
        this.#overlays = Object.freeze({ MENU: actionsFor(contexts.MENU), PAUSE: actionsFor(contexts.PAUSE) });
        for (const { id, inputContext, metadata } of definitions) {
            if (!Object.hasOwn(spaces, inputContext) || id !== inputContext.toLowerCase().replaceAll('_', '-')
                || this.#profiles.has(id) || !renderer || metadata?.renderer !== renderer) {
                throw new TypeError('Invalid 2D game registration ' + id);
            }
            this.#profiles.set(id, Object.freeze({
                gameId: id, inputContext, renderer, simulationHz: SIMULATION_HZ,
                space: spaces[inputContext], actions: actionsFor(contexts[inputContext]),
            }));
        }
    }

    profile(gameId) {
        const profile = this.#profiles.get(gameId);
        if (!profile) throw new RangeError('Unregistered 2D game ' + gameId);
        return profile;
    }

    begin(gameId, presentedFrames) {
        const profile = this.profile(gameId);
        this.#lastFrame = presentedFrames;
        this.#current = { profile, sessionId: ++this.#sequence, ticks: 0, frames: 0 };
    }

    sample(context, source) {
        const session = this.#current;
        if (!session) return {};
        session.ticks++;
        if (Object.hasOwn(this.#overlays, context)) return semanticInput(this.#overlays[context], source);
        const { inputContext, actions } = session.profile;
        return semanticInput(actions, inputContext === context ? source : null);
    }

    presented(counter) {
        if (!this.#current || !Number.isSafeInteger(counter) || counter <= this.#lastFrame) return;
        this.#lastFrame = counter;
        this.#current.frames++;
    }

    snapshot() {
        if (!this.#current) return null;
        const { profile, sessionId, ticks, frames } = this.#current;
        const { gameId, simulationHz, space, inputContext, renderer } = profile;
        return { gameId, sessionId, simulationHz, space, inputContext, renderer, ticks, frames };
    }

    end() {
        this.#current = null;
    }
}
