export const scorePath = id => 'assets/score/lantern-v1/' + id + '.mp3';

export default class LanternScore {
    constructor() {
        this.reset();
    }

    reset() {
        this.pause();
        this.buffer = null;
        this.offset = 0;
        this.failed = false;
    }

    pause() {
        this.pending?.abort();
        this.pending = null;
        if (!this.source) return;
        this.offset = (this.offset + Math.max(0, this.context.currentTime - this.started)) % this.buffer.duration;
        this.source.stop();
        this.source.disconnect();
        this.level.disconnect();
        this.source = this.level = this.context = null;
    }

    play(id, context, bus, sync) {
        if (this.pending || this.source) return true;
        const connection = globalThis.navigator?.connection;
        if (this.failed || !context.decodeAudioData || !globalThis.fetch) return false;
        if (!this.buffer && (connection?.saveData || ['slow-2g', '2g'].includes(connection?.effectiveType))) return false;
        if (!this.buffer) {
            this.load(id, context, sync);
            return true;
        }
        try {
            const now = context.currentTime;
            const source = context.createBufferSource();
            const level = context.createGain();
            source.buffer = this.buffer;
            source.loop = true;
            level.gain.setValueAtTime(0, now);
            level.gain.linearRampToValueAtTime(1, now + .28);
            source.connect(level);
            level.connect(bus);
            source.start(now, this.offset);
            Object.assign(this, { source, level, context, started: now });
            return true;
        } catch {
            this.failed = true;
            return false;
        }
    }

    async load(id, context, sync) {
        const job = this.pending = new AbortController();
        const timer = setTimeout(() => job.abort(), 6500);
        try {
            const response = await fetch(scorePath(id), { signal: job.signal, priority: 'low' });
            if (!response.ok) throw Error('Score unavailable');
            const data = await response.arrayBuffer();
            if (job !== this.pending) return;
            const decoded = await context.decodeAudioData(data);
            if (job !== this.pending) return;
            if (!(decoded.duration > 0) || job.signal.aborted) throw Error('Invalid score');
            this.buffer = decoded;
        } catch {
            if (job !== this.pending) return;
            this.failed = true;
        } finally {
            clearTimeout(timer);
        }
        this.pending = null;
        sync();
    }

    duck() {
        if (!this.level) return;
        const now = this.context.currentTime;
        const volume = this.level.gain;
        volume.cancelScheduledValues(now);
        volume.setValueAtTime(volume.value, now);
        volume.linearRampToValueAtTime(.42, now + .035);
        volume.linearRampToValueAtTime(1, now + .53);
    }
}
