const prefix = '/api/v1/native';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[47][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const bearer = /^[0-9a-f]{64}$/;
const commands = Object.freeze({
    player: new Set(['exchange','revoke','check-in','profile','catalog','start','complete','ranking','coupons','recovery-code','recover']),
    staff: new Set(['register','recover-player','finalize','reconcile','redeem']),
});
export class NativeRuntimeClient {
    #token = null;
    #generation = 0;
    #audience;
    #fetch;
    constructor({ audience = 'player', transport = globalThis.fetch.bind(globalThis) } = {}) {
        if (!Object.hasOwn(commands, audience)) throw new Error('Invalid native audience.');
        this.#audience = audience; this.#fetch = transport;
    }
    get connected() { return this.#token !== null; }
    get sessionGeneration() { return this.#generation; }
    useToken(token) {
        if (typeof token !== 'string' || !bearer.test(token)) throw new Error('Invalid credential.');
        this.#token = token; this.#generation++;
    }
    clear() { this.#token = null; this.#generation++; }
    async command(operation, body, credential = this.#token) {
        if (!commands[this.#audience].has(operation) || typeof credential !== 'string' || !bearer.test(credential)) throw new Error('Native operation unavailable.');
        if (globalThis.navigator?.serviceWorker?.controller) throw new Error('Native runtime requires an uncontrolled page.');
        const generation=this.#generation;
        const headers = { Accept: 'application/json', Authorization: 'Bearer ' + credential };
        const options = { method: 'POST', headers, credentials: 'omit', cache: 'no-store', redirect: 'error', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(15000) };
        if (body !== undefined) { headers['Content-Type'] = 'application/json'; options.body = JSON.stringify(body); }
        const response = await this.#fetch(prefix + '/' + this.#audience + '/' + operation, options);
        if (!response.ok || response.redirected || !response.headers.get('content-type')?.includes('application/json')) throw new Error('Native request rejected.');
        const result = await response.json();
        if (generation!==this.#generation || globalThis.navigator?.serviceWorker?.controller) throw new Error('Native session changed.');
        if (!result || typeof result !== 'object' || Array.isArray(result)) throw new Error('Invalid native response.');
        return result;
    }
    async exchange(enrollment) {
        if (this.#audience !== 'player') throw new Error('Invalid audience.');
        this.clear();
        const result = await this.command('exchange', undefined, enrollment);
        this.useToken(result.token);
    }
    async recover(code) {
        if (this.#audience !== 'player') throw new Error('Invalid audience.');
        this.clear();
        const result = await this.command('recover', undefined, code);
        this.useToken(result.token);
    }
    async revoke() { try { await this.command('revoke'); } finally { this.clear(); } }
}
export class NativeRunnerSessionAdapter {
    #client;
    #competition;
    #generation;
    #pending = null;
    #startRequest = null;
    #active = null;
    #busy = false;
    constructor(client, competition) {
        if (!uuid.test(competition)) throw new Error('Invalid competition.');
        if (!client.connected) throw new Error('Native player session required.');
        this.#client = client; this.#competition = competition; this.#generation = client.sessionGeneration;
    }
    get connected() { return this.#client.connected && this.#generation === this.#client.sessionGeneration; }
    get pending() { return this.connected && Boolean(this.#pending); }
    assertSession() { if (!this.connected) throw new Error('Native session changed.'); }
    async start({width, character, seed, practice = false} = {}) {
        this.assertSession();
        if (practice || seed !== undefined) return {mode:'practice', seed:seed ?? Date.now(), track_width:width};
        if (!this.connected || this.#pending || this.#active || this.#busy) throw new Error('Native ranked start unavailable.');
        if (this.#startRequest && (this.#startRequest.character !== character || this.#startRequest.width !== width)) throw new Error('Conflicting native start retry.');
        this.#startRequest ??= {competition:this.#competition,request:crypto.randomUUID(),character,width};
        this.#busy = true;
        try {
            const result = await this.#client.command('start', this.#startRequest);
            if (!uuid.test(result.run_id) || !Number.isSafeInteger(result.seed) || result.seed < 1 || result.seed > 4294967295 || result.track_width !== width || typeof result.rules_version !== 'string' || !Number.isFinite(Date.parse(result.expires_at))) throw new Error('Invalid native run.');
            if (result.content_week !== null && (!Number.isSafeInteger(result.content_week) || result.content_week < 0)) throw new Error('Invalid content week.');
            this.#active = result.run_id; this.#startRequest = null;
            return {...result, mode:'ranked'};
        } finally { this.#busy = false; }
    }
    async finish(run, model, replay) {
        this.assertSession();
        if (run?.mode !== 'ranked') return {status:'practice',score:model?.score};
        if (!replay?.valid || run.run_id !== this.#active || this.#busy || this.#pending) throw new Error('Native replay unavailable.');
        const proof = replay.payload();
        this.#pending = structuredClone({run:run.run_id,ticks:proof.ticks,transitions:proof.transitions});
        return this.retry();
    }
    async retry() {
        this.assertSession();
        if (!this.#pending || this.#busy) throw new Error('No available pending replay.');
        this.#busy = true;
        try {
            const result = await this.#client.command('complete', this.#pending);
            if (result.run_id !== this.#pending.run || result.status !== 'verified' || !Number.isSafeInteger(result.score) || result.score < 0) throw new Error('Invalid verified result.');
            this.#pending = null; this.#active = null;
            return result;
        } finally { this.#busy = false; }
    }
}
