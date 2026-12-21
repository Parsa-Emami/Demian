import { CAFE_STATIC_COLLIDERS } from '../../../shared/cafe/CafeReferenceLayout.js';
import { freezeCafe } from '../../../shared/cafe/CafeWalkthroughScene.js';
import { FOYER } from './FoyerLayout.js';

const cells = new Map(CAFE_STATIC_COLLIDERS.map(cell => [cell.id, cell]));
const west = cells.get('fbx-solid-11');
const east = cells.get('fbx-solid-12');
const leftEdge = west.position.x - west.halfExtents.x;
const rightEdge = east.position.x + east.halfExtents.x;

export const SALON_THRESHOLD = -56.52;

function group(id, kind, ...ids) {
    const parts = ids.map(n => cells.get('fbx-solid-' + n));
    const x = Math.max(leftEdge, Math.min(...parts.map(c => c.position.x - c.halfExtents.x)));
    const z = Math.min(...parts.map(c => c.position.z - c.halfExtents.z));
    const right = Math.min(rightEdge, Math.max(...parts.map(c => c.position.x + c.halfExtents.x)));
    const depth = Math.min(FOYER.returnCounter.z, Math.max(...parts.map(c => c.position.z + c.halfExtents.z)));
    return { id, kind, x, z, width: right - x, height: depth - z, depth, ids };
}

export const SALON_PIECES = freezeCafe([
    group('basin-west', 'basin', 28),
    group('basin-east', 'basin', 30),
    group('shelving-service', 'shelving', 64),
    group('shelving-lounge', 'shelving', 82, 83),
    group('planter', 'planter', 66, 70, 72, 78),
    group('sofa-west', 'sofa', 119),
    group('armchair-west-north', 'armchair', 84, 85, 86, 87, 88, 89, 90, 91, 92, 94, 95, 97, 98, 102, 103),
    group('armchair-west-south', 'armchair', 106, 108, 109, 111, 112, 115, 117, 120, 121, 122, 123, 124, 125, 126, 127),
    group('coffee-west', 'coffee', 114),
    group('dining-east', 'dining', 93, 96, 99, 107, 110, 113, 116, 118),
    group('dining-north', 'dining', 147, 148, 154, 156, 160),
    group('dining-west-north', 'dining', 149, 150, 151, 155, 159, 161, 162, 163, 164, 165),
    group('dining-west-south', 'dining', 168, 170, 171, 172, 173, 176, 177, 182, 183, 185),
    group('dining-south', 'dining', 175, 178, 184, 186, 192),
    group('sofa-east', 'sofa', 174),
    group('armchair-east-north', 'armchair', 143, 152, 157, 158),
    group('armchair-east-south', 'armchair', 179, 191, 196),
    group('coffee-east', 'coffee', 169),
    group('reading', 'reading', 209, 210, 211, 212, 213, 214, 215, 217, 218, 219, 221),
    group('counter-head', 'counter', 220),
    group('counter', 'counter', 222),
    group('espresso', 'espresso', 223, 224, 225, 228, 229, 237),
    group('shelving-bar', 'shelving', 227, 236, 243),
]);

export const SALON_WALLS = freezeCafe([
    group('gallery-north-west', 'wall', 1),
    group('gallery-north', 'wall', 2),
    group('gallery-north-east', 'wall', 3),
    group('gallery-post-west', 'post', 4, 5, 8, 9),
    group('gallery-post-east', 'post', 6, 7, 10),
    group('gallery-west', 'wall', 11),
    group('gallery-east', 'wall', 12),
    group('gallery-threshold-west', 'partition', 13, 15),
    group('gallery-threshold-east', 'partition', 14, 16),
    group('landing-post-west', 'post', 17, 19),
    group('landing-post-east', 'post', 18, 20),
    group('landing-west', 'partition', 21),
    group('landing-east', 'partition', 22),
    group('landing-wall', 'wall', 23),
    group('washroom-north', 'partition', 24),
    group('washroom-west', 'partition', 25),
    group('washroom-divider', 'partition', 26),
    group('washroom-post', 'post', 29),
    group('washroom-east', 'wall', 27),
    group('washroom-entry', 'partition', 31, 32, 33),
    group('washroom-south', 'partition', 34),
    group('service-west', 'wall', 37),
    group('service-east', 'wall', 38, 42, 60),
    group('service-divider', 'partition', 39),
    group('service-post-west', 'post', 40, 43, 45, 48, 51),
    group('service-post', 'post', 41),
    group('service-stop', 'post', 44),
    group('service-trim', 'post', 47),
    group('service-rail', 'partition', 46, 49, 50),
    group('service-ledge', 'partition', 52),
    group('hall-north-west', 'wall', 62),
    group('hall-divider-north', 'partition', 53),
    group('hall-trim-north', 'post', 54, 55),
    group('hall-divider-center', 'partition', 56),
    group('hall-trim-south', 'post', 57, 58),
    group('hall-divider-south', 'partition', 63),
    group('hall-threshold', 'partition', 65),
    group('hall-lintel', 'partition', 68, 69, 71),
    group('hall-threshold-east', 'wall', 67),
    group('hall-post-west', 'post', 76, 79),
    group('hall-post', 'post', 77),
    group('hall-base', 'post', 80),
    group('hall-jamb', 'post', 74),
    group('hall-post-east', 'post', 81),
    group('lounge-west-north', 'wall', 100),
    group('lounge-west-trim', 'post', 104),
    group('lounge-west-south', 'wall', 130),
    group('lounge-east-north', 'wall', 101),
    group('lounge-east-trim', 'post', 105),
    group('lounge-east-south', 'wall', 131),
    group('lounge-post-west', 'post', 132, 135, 141, 145),
    group('lounge-post', 'post', 133, 136, 139, 142),
    group('lounge-post-east', 'post', 134, 137, 144, 146),
    group('dining-wall-west-north', 'wall', 166),
    group('dining-west-trim', 'post', 167),
    group('dining-wall-west-south', 'wall', 189),
    group('dining-east-north', 'wall', 153),
    group('dining-east-post', 'post', 180, 181),
    group('dining-east-south', 'wall', 190),
    group('dining-post-west', 'post', 193, 195, 198, 204, 206),
    group('dining-post', 'post', 201, 202, 207),
    group('dining-post-east', 'post', 194, 197, 199, 205, 208),
    group('library-east', 'wall', 216),
    group('library-west', 'wall', 231),
    group('library-post-west', 'post', 232, 234, 235),
    group('bar-west', 'wall', 238),
]);
