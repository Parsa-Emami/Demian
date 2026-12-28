import { execFile } from 'node:child_process';
import { open } from 'node:fs/promises';
import { setTimeout as sleepMs } from 'node:timers/promises';
import { promisify } from 'node:util';
import { thermalLevels } from './summary.mjs';

const execute = promisify(execFile);

export function readAndroid(battery, service) {
    if (/UPDATES STOPPED/i.test(battery) || /IsStatusOverride:\s*true/i.test(service)) {
        throw Error('Android sensor overrides detected. Only unmodified readings are supported.');
    }
    const field = (text, key) => new RegExp('^\\s*' + key + ':\\s*([^\\s]+)\\s*$', 'mi').exec(text)?.[1];
    const level = Number(field(battery, 'level'));
    const scale = Number(field(battery, 'scale'));
    if (field(battery, 'present') !== 'true' || !Number.isInteger(level) || !Number.isInteger(scale)
        || scale <= 0 || level < 0 || level > scale) throw Error('Battery service is unavailable or malformed.');
    const sources = ['AC', 'USB', 'Wireless', 'Dock'].map(name => field(battery, name + ' powered'));
    const off = sources.slice(0, 3).every(x => x === 'false') && (sources[3] ?? 'false') === 'false';
    const power = sources.includes('true') ? 'external'
        : off && field(battery, 'status') === '3' ? 'discharging' : 'unknown';
    const charge = Number(field(battery, 'Charge counter'));
    const temp = Number(field(battery, 'temperature'));
    const status = field(service, 'Thermal Status');
    const ready = field(service, 'HAL Ready') === 'true' && field(service, 'IsStatusOverride') === 'false';
    return {
        batteryPct: 100 * level / scale, power,
        batteryC: Number.isInteger(temp) && temp >= -500 && temp <= 1200 ? temp / 10 : null,
        chargeUAh: Number.isInteger(charge) && charge > 0 && charge < 2147483647 ? charge : null,
        thermal: ready && /^[0-6]$/.test(status) ? thermalLevels['android-adb'][Number(status)] : null,
    };
}

export async function captureAndroid({ run, seconds, now = () => performance.now(), sleep = sleepMs, signal }) {
    if (!Number.isInteger(seconds) || seconds < 30 || seconds > 10800) throw Error('Use 30–10800 whole seconds.');
    for (const prop of ['ro.kernel.qemu', 'ro.boot.qemu']) {
        const value = await run(['shell', 'getprop', prop]);
        if (/^(1|true)$/i.test(value.trim())) throw Error('Emulator detected.');
    }
    const report = { schema: 1, source: 'android-adb', startedAt: new Date().toISOString(), samples: [] };
    const start = now();
    while (!signal?.aborted) {
        const battery = await run(['shell', 'dumpsys', 'battery']).catch(error => {
            if (!signal?.aborted || report.samples.length < 2) throw error;
            return null;
        });
        if (battery === null) break;
        const elapsedMs = Math.round(now() - start);
        const thermal = await run(['shell', 'dumpsys', 'thermalservice']).catch(() => '');
        const sample = readAndroid(battery, thermal);
        report.samples.push({ elapsedMs, ...sample });
        if (elapsedMs >= seconds * 1000 || signal?.aborted) break;
        const next = Math.min(elapsedMs + 15000, seconds * 1000);
        await sleep(Math.max(0, next - (now() - start)), undefined, { signal })
            .catch(error => { if (!signal?.aborted) throw error; });
    }
    return report;
}

async function main() {
    const [target, output, duration = '1200', ...extra] = process.argv.slice(2);
    if (!target || target.startsWith('-') || target.startsWith('emulator-') || !output || extra.length) {
        throw Error('Usage: node android.mjs <adb-target> <new-private-file.json> [seconds]');
    }
    const run = async args => {
        try {
            const result = await execute('adb', ['-s', target, ...args], { timeout: 5000, maxBuffer: 1048576 });
            return result.stdout;
        } catch {
            throw Error('ADB unavailable. Check the selected paired device and its connection.');
        }
    };
    if ((await run(['get-state'])).trim() !== 'device') throw Error('An authorized device is required.');
    const handle = await open(output, 'wx', 0o600);
    const stop = new AbortController();
    process.once('SIGINT', () => stop.abort());
    try {
        console.error('Starting read-only sampling. End the QA recording first, then press Ctrl+C.');
        const trace = await captureAndroid({ run, seconds: Number(duration), signal: stop.signal });
        await handle.writeFile(JSON.stringify(trace) + '\n');
        console.error('Samples saved:', trace.samples.length);
    } finally {
        await handle.close();
    }
}

if (import.meta.main) main().catch(error => { console.error(error.message); process.exitCode = 1; });
