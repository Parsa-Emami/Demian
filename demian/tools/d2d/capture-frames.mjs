import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright';

const { values } = parseArgs({ options: { url: { type: 'string' }, out: { type: 'string' } } });
assert(values.url && values.out, 'Pass --url http://127.0.0.1:4290/ --out /tmp/d2d');
const output = resolve(values.out);
const hash = value => createHash('sha256').update(value).digest('hex');
const epoch = Date.parse('2026-12-20T12:00:00Z');
const fps = 20;

export async function capture(kind, profiles, play) {
    const response = await fetch(new URL('release-version.json', values.url));
    assert.equal(response.status, 200);
    const manifest = await response.text();
    await mkdir(output, { recursive: true });
    const browser = await chromium.launch({
        executablePath: process.env.DEMIAN_BROWSER_EXECUTABLE || process.env.CHROMIUM_PATH || undefined,
        args: ['--disable-gpu', '--disable-dev-shm-usage'],
    });
    try {
        const report = {
            schema: 1, browser: browser.version(), hardwareMeasured: false, performanceBenchmark: false,
            recording: 'Software rendering, emulated touch on mobile profiles, stepped browser clock.',
            release: JSON.parse(manifest).version, releaseManifestSha256: hash(manifest),
        };
        const list = report[kind === 'world' ? 'profiles' : 'games'] = [];
        for (const profile of profiles) {
            const { name, width, height, slug, mobile, reduced } = profile;
            const page = await browser.newPage({
                viewport: { width, height }, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: mobile ? 2 : 1,
                serviceWorkers: 'block', reducedMotion: reduced ? 'reduce' : 'no-preference',
            });
            const errors = [];
            page.on('pageerror', error => errors.push(error.message));
            page.on('response', r => { if (r.status() >= 400) errors.push(r.status() + ' ' + new URL(r.url()).pathname); });
            const dir = await mkdtemp(join(output, '.frames-'));
            const video = name + '.mp4';
            const sha256 = {};
            let frames = 0;
            const frame = async (count = 1, still) => {
                let png;
                for (let i = 0; i < count; i++) {
                    await page.clock.runFor(1000 / fps);
                    png = await page.screenshot({ scale: 'css', path: join(dir, String(frames++).padStart(5, '0') + '.png') });
                }
                if (still) {
                    await writeFile(join(output, still), png);
                    sha256[still] = hash(png);
                }
                return frames;
            };
            try {
                await page.clock.install({ time: new Date(epoch) });
                if (kind === 'arcade') await page.clock.setFixedTime(new Date(epoch));
                await page.goto(values.url, { waitUntil: 'domcontentloaded' });
                await page.waitForFunction(() => window.demianGameApplication?.sessionState === 'menu');
                assert.equal(await page.locator('meta[name="demian-static-release"]').getAttribute('content'), 'true');
                const press = selector => mobile ? page.locator(selector).tap() : page.locator(selector).click();
                await press('.menu-character-button');
                await press(`[data-select-character="builtin-${slug}"]`);
                await page.waitForFunction(slug => window.demianGameApplication.characterVisuals.activeSlug === slug, slug);
                if (!mobile) await page.keyboard.press('Escape');
                await page.waitForFunction(() => document.querySelector('[data-character-manager]').dataset.sidebarState === 'collapsed');
                const result = await play({ page, profile, frame, press, epoch });
                assert.deepEqual(errors, []);
                assert.deepEqual(await page.evaluate(() => [...window.demianGameApplication.runtime.errorCounts]), []);
                execFileSync('ffmpeg', [
                    '-nostdin', '-loglevel', 'error', '-framerate', String(fps), '-i', join(dir, '%05d.png'),
                    '-pix_fmt', 'yuv420p', '-c:v', 'libx264', '-threads', '2', '-crf', '16', '-movflags', '+faststart', join(dir, video),
                ]);
                await rename(join(dir, video), join(output, video));
                sha256[video] = hash(await readFile(join(output, video)));
                list.push({ ...profile, video, fps, frames, durationSeconds: frames / fps, sha256, ...result });
                console.log(name, frames, 'frames');
            } finally {
                await page.close();
                await rm(dir, { recursive: true, force: true });
            }
        }
        await writeFile(join(output, kind + '.json'), JSON.stringify(report, null, 2) + '\n');
    } finally {
        await browser.close();
    }
}
