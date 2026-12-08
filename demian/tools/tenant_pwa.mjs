import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { validateBrand } from '../resources/js/ui/TenantBranding.js';

export function tenantManifest(base, profile, brand) {
    const tokens = brand === null ? null : validateBrand(brand);
    if (profile !== null && (!tokens || !profile || typeof profile !== 'object' ||
        Object.keys(profile).sort().join(',') !== 'icons,slug' ||
        typeof profile.slug !== 'string' || !/^[a-z0-9](?:[a-z0-9-]{0,46}[a-z0-9])?$/.test(profile.slug) ||
        (profile.icons !== null && (!profile.icons || Object.keys(profile.icons).sort().join(',') !== '192,512' ||
        !Object.values(profile.icons).every(v => typeof v === 'string' && /^[a-f0-9]{64}$/.test(v)))))) {
        throw Error('Invalid public PWA profile.');
    }
    const result = { ...base, id: profile === null ? './' : './?pwa=' + profile.slug };
    if (tokens) Object.assign(result, { name: tokens.name, short_name: Array.from(tokens.name).slice(0, 24).join(''),
        theme_color: tokens.surface, background_color: tokens.surface });
    if (profile?.icons) result.icons = base.icons.map(icon => ({ ...icon, purpose: 'any' }));
    return result;
}

export function validateIcon(bytes, size, digest) {
    if (![192, 512].includes(size) || bytes.length < 45 || bytes.length > 1024 * 1024 ||
        bytes.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a' ||
        bytes.readUInt32BE(8) !== 13 || bytes.toString('ascii', 12, 16) !== 'IHDR' ||
        bytes.readUInt32BE(16) !== size || bytes.readUInt32BE(20) !== size ||
        createHash('sha256').update(bytes).digest('hex') !== digest) throw Error('Invalid pinned PWA icon.');
    return bytes;
}

export function buildTenantPwa(root, out, brand) {
    const raw = readFileSync(join(root, 'config/static-pwa-profile.json'));
    if (raw.length > 2048) throw Error('Public PWA profile too large.');
    const profile = JSON.parse(raw);
    const base = JSON.parse(readFileSync(join(root, 'public/manifest.webmanifest'), 'utf8'));
    const manifest = tenantManifest(base, profile, brand);
    if (profile?.icons) {
        const icons = [192, 512].map(size => [size, validateIcon(
            readFileSync(join(root, 'config/public-pwa-' + size + '.png')), size, profile.icons[size])]);
        for (const [size, bytes] of icons) writeFileSync(join(out, 'icons/demian-' + size + '.png'), bytes);
    }
    writeFileSync(join(out, 'manifest.webmanifest'), JSON.stringify(manifest, null, 2) + '\n');
    return manifest;
}
