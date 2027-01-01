import { subjects as archive } from './subjects.mjs';
import profile from '../../sources/arsal-v17/profile/layout.json' with { type:'json' };

export { directions } from './subjects.mjs';

const [x, y] = profile.gaze;
const arsal = {
    ...archive.find(actor => actor.slug === 'arsal'),
    ...profile,
    source: 'sources/arsal-v17/profile/arsal.webp',
    layout: 'sources/arsal-v17/profile/layout.json',
    eyes: [(168 - x) * 384 / 168, y * 276 / profile.chin],
    coat: '#29252c', pants: '#2e2a2e', shoes: '#1a161b', skin: '#f6ad75',
    leg: 1.12, width: 1.04,
};

export const subjects = archive.map(actor => actor.slug === arsal.slug ? arsal : actor);
