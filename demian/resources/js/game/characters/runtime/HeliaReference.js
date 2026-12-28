import { HELIA_DIRECTIONAL_PREVIEW, HELIA_GOLDEN_PREVIEW, heliaProfileRevision } from '../manifests/CharacterManifestRegistry.js';

const integrity = Object.freeze({
    lite: 'sha256-WolBMHG6KQnk34qd3w3ioJLrFG00QiGE89YcV8g47PA=',
    compact: 'sha256-zqHKi1n4rP8ZcoG4glKKIZZHH2j/q7kr1kkfPXqnQ2k=',
    runtime: 'sha256-3aTzMz+Nyln+xHfgxZVVHQpmf0BCt/MpfWMGzpD3QKw=',
    mobile: 'sha256-HUsTOYchXQYe6MBEzpEDmC80yy3xqTRDp3HEOpljGJw=',
    desktop: 'sha256-K2mI54cSPX4JVlacf7f1prmrYVW/BIWyRxqPxylM62c=',
    detail: 'sha256-D03OLvr1Re5JpnecLLIBV2Rx6YNFa4oX44x6X4Ej/iI=',
    runner: 'sha256-O0MtHxPZNsm6gVxtvuIb5C7HnW7HAjhsKge7QGjtJ3Q=',
});

export const HELIA_RUNNER_IMAGE_REVISION = 'fcd235e3daf9d3f363797ee5022a82031a984047e6362a32479d8a57f052e2ad';

export function heliaReference(revision, variant) {
    const expected = heliaProfileRevision(revision, variant);
    if (variant === 'runner' ? expected !== HELIA_DIRECTIONAL_PREVIEW : expected !== HELIA_GOLDEN_PREVIEW) return;
    return Object.hasOwn(integrity, variant) ? integrity[variant] : undefined;
}

export function assertHeliaSheet(atlas, image) {
    const { size, variant, motionSourceRevision, artRevision } = atlas.meta;
    const valid = variant === 'runner' ? artRevision === HELIA_DIRECTIONAL_PREVIEW
        : artRevision === HELIA_GOLDEN_PREVIEW && motionSourceRevision === HELIA_DIRECTIONAL_PREVIEW;
    if (valid && size?.w > 0 && size?.h > 0 && image.naturalWidth === size.w && image.naturalHeight === size.h) return;
    const error = new Error('Helia reference and decoded sheet disagree for ' + variant);
    error.code = 'ASSET_INTEGRITY';
    throw error;
}
