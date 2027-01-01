import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import DinoRunGame from '../../resources/js/game/games/dino-run/DinoRunGame.js';
import RunnerUltimateModel from '../../resources/js/game/games/dino-run/RunnerUltimateModel.js';
import CanvasCharacterAvatar from '../../resources/js/game/characters/CanvasCharacterAvatar.js';
import { runnerRoute, runnerSeed } from '../../tools/device-lab/runner-benchmark.mjs';

for (const slug of ['helia', 'hannaneh']) test(slug + ' keeps a full Dino Run stride through jumps and slides', () => {
    const path = slug === 'helia' ? '../../../playable' : '../../public';
    const atlas = JSON.parse(readFileSync(new URL(`${path}/assets/characters/${slug}/dino-run-v16/atlas.json`, import.meta.url)));
    const route=runnerRoute();
    const game=new DinoRunGame();
    game.context={root:{dataset:{}},app:{sessionState:'playing'},eventBus:{emit(){}}};
    game.environment={reducedMotion:false};
    game.model=new RunnerUltimateModel(runnerSeed);
    game.actor={position:{x:100,z:0},forward:{x:1,z:0},speed:0,grounded:true,airborne:false,jumpVelocity:0,jumpForce:6.5,motionState:'idle'};
    game.avatar=new CanvasCharacterAvatar({slug,image:{},atlas,player:true,sideView:true});
    game.avatar.sync(game.actor,0);
    const frames = new Map();
    let index = 0, pressed = null;
    for (let tick=1;tick<=1800;tick++) {
        const changed=route[index]?.tick===tick;
        if (changed) pressed=route[index++].key;
        const jump=pressed==='jump';
        game.fixedUpdate(1/60,{jump:tick===1||changed&&jump,jumpHeld:jump,duck:pressed==='duck'});
        const name=game.runnerFrameAt(Math.abs(Math.sin(tick*797.422))), state=game.avatar.state;
        const frame = atlas.frames[name];
        assert.ok(frame && frame.w > 0 && frame.h > 0, `${slug}/${tick}/${name}`);
        assert.ok(frame.x >= 0 && frame.y >= 0 && frame.x + frame.w <= atlas.meta.size.w && frame.y + frame.h <= atlas.meta.size.h);
        if (!frames.has(state)) frames.set(state, new Set());
        frames.get(state).add(name);
    }
    assert.equal(game.model.status,'running');
    assert.ok(game.model.passed > 0);
    for (const state of ['run', 'jump', 'slide']) {
        assert.ok(frames.get(state)?.size > 1, `${slug} did not animate ${state}: ${[...frames.keys()]}`);
    }
});
