import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import DinoRunGame from '../../resources/js/game/games/dino-run/DinoRunGame.js';
import RunnerUltimateModel from '../../resources/js/game/games/dino-run/RunnerUltimateModel.js';
import CanvasCharacterAvatar from '../../resources/js/game/characters/CanvasCharacterAvatar.js';
import { runnerRoute, runnerSeed } from '../../tools/device-lab/runner-benchmark.mjs';
import { RunnerCells } from '../../tools/cast/practice/runner-cells.mjs';

const atlas=JSON.parse(readFileSync(new URL('../../../playable/assets/characters/helia/dino-run-v16/atlas.json',import.meta.url)));

test('Dino Run retains complete strides across jumps and slides with bounded full-size cells',()=>{
    const route=runnerRoute();
    const game=new DinoRunGame();
    game.context={root:{dataset:{}},app:{sessionState:'playing'},eventBus:{emit(){}}};
    game.environment={reducedMotion:false};
    game.model=new RunnerUltimateModel(runnerSeed);
    game.actor={position:{x:100,z:0},forward:{x:1,z:0},speed:0,grounded:true,airborne:false,jumpVelocity:0,jumpForce:6.5,motionState:'idle'};
    game.avatar=new CanvasCharacterAvatar({slug:'helia',image:{},atlas,player:true,sideView:true});
    game.avatar.sync(game.actor,0);
    const cache=new RunnerCells();
    const allocated=new Set();
    let index=0, pressed=null, paints=0;
    for (let tick=1;tick<=1800;tick++) {
        const changed=route[index]?.tick===tick;
        if (changed) pressed=route[index++].key;
        const jump=pressed==='jump';
        game.fixedUpdate(1/60,{jump:tick===1||changed&&jump,jumpHeld:jump,duck:pressed==='duck'});
        const name=game.runnerFrameAt(Math.abs(Math.sin(tick*797.422))), state=game.avatar.state;
        const cell=cache.get(name,state,false,(canvas={width:320,height:320})=>{
            paints++;
            allocated.add(canvas);
            canvas.name=name;
            canvas.state=state;
            return {canvas};
        });
        assert.equal(cell.canvas.name,name);
        assert.equal(cell.canvas.state,state);
    }
    assert.equal(game.model.status,'running');
    assert.ok(game.model.passed>0 && paints>90 && paints<170);
    assert.ok(allocated.size<=88);
    cache.clear();
    for (const canvas of allocated) assert.equal(canvas.width+canvas.height,0);
});

test('a change of expression, motion preference or menu visit requires a fresh painting',()=>{
    const cache=new RunnerCells(), draw=()=>({canvas:{}}), name='side_run_e_000';
    const cell=cache.get(name,'run',false,draw);
    assert.equal(cache.get(name,'run',false,draw),cell);
    assert.notEqual(cache.get(name,'run',true,draw),cell);
    assert.notEqual(cache.get(name,'blink',false,draw),cell);
    cache.clear();
    assert.notEqual(cache.get(name,'run',false,draw),cell);
});
