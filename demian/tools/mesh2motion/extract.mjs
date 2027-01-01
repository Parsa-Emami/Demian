import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { AnimationMixer, LoopOnce, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const { values, positionals: [cache] } = parseArgs({
    allowPositionals: true,
    options: { download: { type: 'boolean' }, check: { type: 'boolean' }, all: { type: 'boolean' } },
});
if (!cache) throw Error('Pass the directory containing the pinned GLBs. See tools/mesh2motion/README.md.');
const inventory = JSON.parse(await readFile(new URL('./inventory.json', import.meta.url)));
const target = new URL('../../resources/js/game/rendering2d/MeshClips.js', import.meta.url);
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const columns = ['lean', 'head', 'armL', 'elbowL', 'armR', 'elbowR', 'thighL', 'kneeL', 'thighR', 'kneeR', 'hip', 'heelL', 'heelR'];
const degrees = angle => Math.round(angle * 180 / Math.PI);

async function readClip(name) {
    const file = join(cache, name + '.glb');
    let bytes;
    let downloaded = false;
    try {
        bytes = await readFile(file);
    } catch (error) {
        if (error.code !== 'ENOENT' || !values.download) throw error;
        const url = inventory.baseUrl + name + '.glb';
        const response = await fetch(url, { signal: AbortSignal.timeout(60000) });
        if (!response.ok) throw Error(url + ' returned ' + response.status);
        bytes = new Uint8Array(await response.arrayBuffer());
        downloaded = true;
    }
    if (createHash('sha256').update(bytes).digest('hex') !== inventory.sha256[name]) {
        throw Error('Unexpected GLB content for ' + name);
    }
    if (downloaded) await writeFile(file, bytes);
    return loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
}

function sample(scene, scale, ankle) {
    scene.updateMatrixWorld(true);
    const position = id => new Vector3().setFromMatrixPosition(scene.getObjectByName(id).matrixWorld);
    const bone = (from, to) => position(to).sub(position(from));
    const pitch = axis => degrees(Math.atan2(axis.z, axis.y));
    function limb(first, second, third, side) {
        const upper = bone(first + side, second + side);
        const lower = bone(second + side, third + side);
        return [degrees(Math.atan2(upper.z, -upper.y)), degrees(upper.angleTo(lower))];
    }
    const heel = side => Math.round(Math.max(0, position('foot_' + side).y - ankle) * scale);
    return [
        pitch(bone('pelvis', 'neck_01')), pitch(bone('head', 'head_leaf')),
        ...limb('upperarm_', 'lowerarm_', 'hand_', 'l'), ...limb('upperarm_', 'lowerarm_', 'hand_', 'r'),
        ...limb('thigh_', 'calf_', 'foot_', 'l'), ...limb('thigh_', 'calf_', 'foot_', 'r'),
        Math.round(position('pelvis').y * scale), heel('l'), heel('r'),
    ];
}

async function extract(name) {
    const { scene, animations } = await readClip(name);
    if (animations.length !== 1) throw Error('Unexpected animation count in ' + name);
    const [clip] = animations;
    const height = scene.getObjectByName('head_leaf').getWorldPosition(new Vector3()).y;
    const ankle = scene.getObjectByName('foot_l').getWorldPosition(new Vector3()).y;
    const mixer = new AnimationMixer(scene);
    const action = mixer.clipAction(clip).setLoop(LoopOnce, 1);
    action.clampWhenFinished = true;
    action.play();
    const duration = clip.duration * (name === 'slide-start' ? .75 : 1);
    const frames = Array.from({ length: 17 }, (_, i) => {
        mixer.setTime(duration * i / 16);
        return sample(scene, 1000 / height, ankle);
    });
    if (frames.some(frame => frame.length !== columns.length || !frame.every(Number.isInteger))) throw Error('Invalid frame in ' + name);
    return { ms: Math.round(1000 * duration), frames };
}

await mkdir(cache, { recursive: true });
const names = values.all ? Object.keys(inventory.sha256) : inventory.runtime;
const clips = {};
for (const name of names) clips[name] = await extract(name);
const encode = list => JSON.stringify({ columns, clips: Object.fromEntries(list.map(name => [name, clips[name]])) }) + '\n';
if (values.all) await writeFile(join(cache, 'human-all.json'), encode(names));
const output = 'export default ' + encode(inventory.runtime).trimEnd() + ';\n';
if (values.check) {
    if (await readFile(target, 'utf8') !== output) throw Error('Motion curves differ from checked-in MeshClips.js');
} else {
    await writeFile(target, output);
}
console.log('Verified %d Mesh2Motion clips. %d runtime curves, %d bytes.', names.length, inventory.runtime.length, output.length);
