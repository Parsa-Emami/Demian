const prefix = '/api/v1/native';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[47][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const bearer = /^[0-9a-f]{64}$/;
const commands = Object.freeze({
    player: new Set(['exchange','revoke','check-in','profile','catalog','start','complete','ranking','coupons','recovery-code','recover','turn-catalog','turn-start','turn-complete']),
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
    async revoke() {
        const token=this.#token;
        this.clear();
        if (token===null) return;
        await this.command('revoke',undefined,token);
    }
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


/** Nonfinancial adapter. Do not mount as a ranked/prize service in the legacy shell. */
export class NativeTurnRehearsalAdapter {
    #client;
    #generation;
    #start = null;
    #run = null;
    #proof = null;
    #busy = false;
    constructor(client) {
        if (!client.connected) throw Error('Native player session required.');
        this.#client=client;this.#generation=client.sessionGeneration;
    }
    get connected(){return this.#client.connected&&this.#client.sessionGeneration===this.#generation;}
    get pending(){return this.connected&&Boolean(this.#proof);}
    #guard(){if(!this.connected||this.#busy)throw Error('Native rehearsal unavailable.');}
    async catalog(){
        this.#guard();
        const result=await this.#client.command('turn-catalog');
        if(result.reward_eligible!==false||result.production_authorized!==false||!Array.isArray(result.contracts))throw Error('Invalid rehearsal catalog.');
        return result.contracts;
    }
    async start(game,gameplay=false){
        this.#guard();
        if(this.#run||this.#proof||typeof gameplay!=='boolean'||!['after-hours','cafe-critters','cafe-drift','cafe-rush','coffee-crash','open-world'].includes(game))throw Error('Invalid rehearsal game.');
        if(this.#start&&(this.#start.game!==game||this.#start.gameplay!==gameplay))throw Error('Conflicting start retry.');
        this.#start??={game,gameplay,request:crypto.randomUUID()};
        this.#busy=true;
        try{
            const r=await this.#client.command('turn-start',this.#start);
            const kind=game==='cafe-drift'||gameplay?'frames':'actions';
            if(r.game_id!==game||!uuid.test(r.run_id)||!Number.isSafeInteger(r.seed)||r.seed<1||r.seed>2147483647||r.proof_kind!==kind||typeof r.rules_version!=='string'||!Number.isFinite(Date.parse(r.expires_at))||r.reward_eligible!==false||r.production_authorized!==false)throw Error('Invalid nonfinancial rehearsal run.');
            this.#run=Object.freeze({...r,mode:'verified-practice'});this.#start=null;
            return this.#run;
        }finally{this.#busy=false;}
    }
    async finish(run,ticks,proof,kind){
        this.#guard();
        if(!this.#run||run?.run_id!==this.#run.run_id||kind!==this.#run.proof_kind||!Number.isSafeInteger(ticks)||ticks<1||!Array.isArray(proof)||this.#proof)throw Error('Invalid rehearsal proof.');
        this.#proof=structuredClone({run:run.run_id,ticks,[kind]:proof});
        return this.retry();
    }
    async retry(){
        this.#guard();if(!this.#run||!this.#proof)throw Error('No pending rehearsal proof.');
        this.#busy=true;
        try{
            const r=await this.#client.command('turn-complete',this.#proof);
            if(r.run_id!==this.#run.run_id||r.game_id!==this.#run.game_id||r.rules_version!==this.#run.rules_version||r.status!=='verified'||r.verification!=='server-replay'||!Number.isSafeInteger(r.score)||r.score<0||r.ticks!==this.#proof.ticks||r.reward_eligible!==false||r.production_authorized!==false)throw Error('Unverified rehearsal result.');
            this.#proof=null;this.#run=null;return r;
        }finally{this.#busy=false;}
    }
}
