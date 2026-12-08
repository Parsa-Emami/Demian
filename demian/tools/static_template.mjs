import { validateGameAvailability } from '../resources/js/game/catalog/PublicGameAvailability.js';
import { validateShowcase } from '../resources/js/game/characters/TenantCharacterShowcase.js';
import { validateEnvironment } from '../resources/js/game/rendering2d/EnvironmentPresentation.js';
import { validateMedia } from '../resources/js/ui/BrandMedia.js';
import { validateBrand } from '../resources/js/ui/TenantBranding.js';

export function renderStaticTemplate(template, { entry, manifest = {}, arcadeApi = '', publicOrigin = '', brandProfile = null, brandMedia = null, environmentProfile = null, characterShowcase = null, gameAvailability = null }) {
    const css = new Set(entry.css ?? []);
    const staticModules = new Set();
    const seen = new Set();
    const visit = keys => {
        for (const key of keys ?? []) {
            if (seen.has(key)) continue;
            seen.add(key);
            const item = manifest[key];
            if (!item?.file) throw new Error('Missing static entry dependency: ' + key);
            if (item.file !== entry.file && item.file.endsWith('.js')) staticModules.add(item.file);
            for (const path of item.css ?? []) css.add(path);
            visit(item.imports);
        }
    };
    visit(entry.imports);
    const tags = [
        ...[...css].map(path => '<link rel="stylesheet" href="build/' + path + '">'),
        ...[...staticModules].map(path => '<link rel="modulepreload" href="build/' + path + '">'),
        '<script type="module" src="build/' + entry.file + '"></script>',
    ].join('\n');
    if (publicOrigin && (!/^https:\/\/[a-z0-9][a-z0-9.-]*$/i.test(publicOrigin)
        || publicOrigin.includes('..'))) {
        throw new Error('DEMIAN_PUBLIC_ORIGIN must be a bare HTTPS hostname.');
    }
    const literals = [];
    const html = template.replace(/\{\{--[\s\S]*?--\}\}/g, '')
        .replace(/@verbatim([\s\S]*?)@endverbatim/g, (_, literal) => {
            literals.push(literal);
            return `\u0000DEMIAN_LITERAL_${literals.length - 1}\u0000`;
        })
        .replace(/@vite\([\s\S]*?\)/, tags)
        .replace('name="demian-static-release" content="false"',
            'name="demian-static-release" content="true"')
        .replace("{{ \\App\\Infrastructure\\Tenancy\\PublicBrandProfile::encoded() }}", '')
        .replace("{{ \\App\\Infrastructure\\Tenancy\\PublicBrandMedia::encoded() }}", '')
        .replace("{{ \\App\\Infrastructure\\Tenancy\\PublicEnvironmentProfile::encoded() }}", '')
        .replace("{{ \\App\\Infrastructure\\Tenancy\\PublicCharacterShowcase::encoded() }}", '')
        .replace("{{ \\App\\Infrastructure\\Tenancy\\PublicGameAvailability::encoded() }}", '')
        .replace(/\{\{\s*csrf_token\(\)\s*\}\}/g, '')
        .replace(/\{\{\s*route\('characters.index'\)\s*\}\}/g, 'characters.json')
        .replace(/\{\{\s*url\('\/api\/v1\/events'\)\s*\}\}/g, 'api/v1/events')
        .replace(/\{\{\s*url\('\/api\/v1\/arcade'\)\s*\}\}/g, arcadeApi);
    if (/@[a-zA-Z_]|\{\{/.test(html)) throw new Error('Unsupported template directive in static export.');
    let result = html.replace(/\u0000DEMIAN_LITERAL_(\d+)\u0000/g, (_, index) => literals[Number(index)]);
    if (brandProfile !== null) {
        const raw=JSON.stringify(validateBrand(brandProfile));
        const escaped=raw.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;');
        const slot='<meta name="demian-brand-profile" content="">';
        if (!result.includes(slot)) throw Error('Missing static brand slot.');
        result=result.replace(slot,()=>'<meta name="demian-brand-profile" content="'+escaped+'">');
    }
    if (brandMedia !== null) {
        if (brandProfile===null) throw Error('Brand media requires public brand profile.');
        const raw=JSON.stringify(validateMedia(brandMedia));
        const escaped=raw.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;');
        const slot='<meta name="demian-brand-media" content="">';
        if(!result.includes(slot))throw Error('Missing public media slot.');
        result=result.replace(slot,()=>'<meta name="demian-brand-media" content="'+escaped+'">');
    }
    if (environmentProfile !== null) {
        const raw=JSON.stringify(validateEnvironment(environmentProfile));
        const escaped=raw.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;');
        const slot='<meta name="demian-environment-profile" content="">';
        if(!result.includes(slot))throw Error('Missing environment slot.');
        result=result.replace(slot,()=>'<meta name="demian-environment-profile" content="'+escaped+'">');
    }
    if (characterShowcase !== null) {
        const raw=JSON.stringify(validateShowcase(characterShowcase));
        const escaped=raw.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;');
        const slot='<meta name="demian-character-showcase" content="">';
        if(!result.includes(slot))throw Error('Missing showcase slot.');
        result=result.replace(slot,()=>'<meta name="demian-character-showcase" content="'+escaped+'">');
    }
    if (gameAvailability !== null) {
        const raw=JSON.stringify(validateGameAvailability(gameAvailability));
        const escaped=raw.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;');
        const slot='<meta name="demian-game-availability" content="">';
        if(!result.includes(slot))throw Error('Missing game availability slot.');
        result=result.replace(slot,()=>'<meta name="demian-game-availability" content="'+escaped+'">');
    }
    if (publicOrigin) {
        const home = publicOrigin + '/';
        result = result.replace('</head>',
            '    <link rel="canonical" href="' + home + '">\n' +
            '    <meta property="og:url" content="' + home + '">\n</head>')
            .replace('"@id": "./#demian"', '"@id": "' + home + '#demian"')
            .replace('"url": "./"', '"url": "' + home + '"');
    }
    return result;
}
