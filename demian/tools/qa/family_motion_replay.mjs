export async function replayFamilyMotion({slug, directions, save, chin, cuts, sheetUnit}) {
    const app = window.demianGameApplication;
    const game = app.activeGame;
    const manager = game.characterManager;
    const player = manager?.activeEntity ?? game.avatar ?? game.avatars?.player;
    const { animator, atlas } = player;
    const track = animator.worldLocomotion;
    const { data, turnaround } = atlas.contours;
    const rig = slug === 'hannaneh' ? slug : 'helia';
    const styled = slug !== rig;
    const dt = 1 / 60;
    const rest = { x: 0, z: 0, run: false };
    const results = [];
    let stage = 'entry', tape, contacts, clips, frames, draws;
    function check(value, description) {
        if (!value) throw Error([slug, app.activeGameId, stage, tape?.length, description].join(' '));
    }
    check(app.sessionState === 'playing' && !app.leaderboards.connected, 'Practice only');
    check(window.demianPreview.look === slug && atlas.meta.slug === rig && track, 'unexpected player');
    check(Boolean(navigator.connection?.saveData) === save, 'wrong data profile');
    check(atlas.pivot.x === .5 && atlas.pivot.y === .94, 'pivot');
    const digests = [];
    const points = [[-11, -32], [-7, -36.5], [0, -39], [2.5, -37]];
    function begin(label, index) {
        stage = label;
        tape = [];
        contacts = [];
        clips = [];
        frames = new Set();
        draws = [];
        const [x, z] = points[index % 4];
        const theta = (index % 4) * Math.PI / 4;
        const offset = index < 4 ? 0 : 14;
        const point = { x: x + Math.cos(theta) * offset, z: z + Math.sin(theta) * offset };
        if (manager) {
            player.idleVariantTimer = 3;
            check(manager.setPosition(point), 'failed to place world player');
            game.focusCharacter({ close: true, follow: true });
        } else {
            const { ground, terrain, player: body } = game.model;
            const surface = ground ?? terrain;
            check(surface.canStand(point), 'blocked start');
            surface.reset('player', point);
            body.position = point;
            player.sync(body);
        }
    }
    function end() {
        const bytes = new TextEncoder().encode(JSON.stringify(tape));
        const states = [...new Set(tape.map(row => row[0]))];
        const row = { stage, ticks: tape.length, clips, states, contacts, exposures: frames.size, draws };
        results.push(row);
        digests.push(crypto.subtle.digest('SHA-256', bytes).then(hash => {
            row.trace = Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, '0')).join('');
        }));
    }
    function tick(input, live = false) {
        if (live) game.fixedUpdate(dt, input);
        else if (manager) player.update(dt, input, game.cameraController.movementBasis());
        else {
            if (game.model.movePlayer) game.model.movePlayer(dt, input);
            else game.model.move(dt, input);
            player.sync(game.model.player, dt, input);
        }
        const { animationName, direction, locomotionPhase, locomotionFrequency } = animator;
        if (clips.at(-1) !== animationName) clips.push(animationName);
        if (track.contact) contacts.push(track.contact.support);
        const exposures = [.25, .5, .75, 1].map(alpha => {
            const s = animator.sample(alpha);
            check(atlas.frames[s.frameName] && atlas.frames[s.nextFrameName]
                && data.joints[data.world[s.frameName]] && Number.isFinite(s.progress), 'unbound frame ' + s.frameName);
            if (animationName === stage.split('/')[1]) frames.add(s.frameName);
            return [s.frameName, s.nextFrameName, s.progress];
        });
        const { x, z } = player.position;
        check(Number.isFinite(x + z + locomotionPhase + locomotionFrequency), 'invalid motion');
        tape.push([player.state, animationName, player.direction, direction, player.facing, player.grounded,
            x, z, player.jumpHeight, locomotionPhase, locomotionFrequency, track.contact, track.sampleHandoff(.5), exposures,
            player.velocity?.x, player.velocity?.z, animator.requestedAnimationName,
            player.state === 'spin' ? player.targetPresentation().width : null]);
    }
    function render() {
        game.renderer?.scene?.camera.jumpTo(player.position);
        draw = null;
        game.render(.5, dt);
        check(!game.renderFailureCount && draw && [draw.x, draw.y, draw.pitch, draw.scaleX, draw.scaleY].every(Number.isFinite), 'head not rendered');
        check(draw.scaleX > 0 && draw.scaleY > 0, 'empty head transform');
        if (styled) {
            const last = window.demianPreview.metrics.last;
            check(last?.kind === 'world' && last.heading === draw.heading, 'stale head exposure');
        }
        if (stage.includes('/')) check(draw.heading === stage.split('/')[0], 'drawn heading ' + draw.heading);
        draws.push(draw);
    }
    const sheet = styled ? ['s','se','e','ne','n','nw','w','sw'] : rig === 'helia'
        ? ['s','se','e','n','ne'] : ['s','se','e','ne','n'];
    let draw;
    const cached = new WeakMap();
    function capture(ctx, head, matrix) {
        const { slot } = head;
        const view = sheet[slot];
        const anchor = cuts[view.replace('w', 'e')];
        const mirrored = matrix.a * matrix.d - matrix.b * matrix.c < 0;
        const left = !styled && (view === 'e' || view === 'se' || (view === 'ne' && rig !== 'helia'));
        const heading = mirrored === left ? view : view.replace('e', 'w');
        check(!styled || !mirrored, 'mirrored head strip');
        const neck = styled ? [84, chin] : rig === 'helia'
            ? [anchor.cx, anchor.cy] : [[250, 675, 1066, 1507, 1927][slot], 220];
        const unit = styled ? anchor.cy * sheetUnit / chin : rig === 'helia' ? sheetUnit : .209;
        const { x, y } = matrix.transformPoint({ x: neck[0], y: neck[1] });
        const scaleX = Math.hypot(matrix.a, matrix.b) / unit;
        const scaleY = Math.hypot(matrix.c, matrix.d) / unit;
        const buffer = [ctx.canvas.width, ctx.canvas.height];
        draw = { tick: tape.length, heading, pitch: Math.atan2(-matrix.c, matrix.d),
            x, y, scaleX, scaleY, cell: atlas.meta.frameSize.w, buffer };
    }
    const originals = [];
    for (const layer of [window.CanvasRenderingContext2D, window.OffscreenCanvasRenderingContext2D]) {
        if (!layer) continue;
        const drawImage = layer.prototype.drawImage;
        originals.push(() => { layer.prototype.drawImage = drawImage; });
        layer.prototype.drawImage = function(image, ...args) {
            if (cached.has(image)) {
                const head = cached.get(image);
                const [x, y, width = image.width, height = image.height] = args;
                check(x === -104 && y === -76 && width === 208 && height === 176, 'wrong exposure placement');
                const placement = this.getTransform().translate(x, y).scale(width / image.width, height / image.height);
                capture(this, head, placement.multiply(head.matrix));
            }
            if (args.length === 8 && args[1] === 0 && (styled ? image.currentSrc?.endsWith('/ensemble/' + slug + '.webp') : image === turnaround)) {
                const slot = args[0] / (styled ? 168 : 384);
                if (Number.isInteger(slot)) {
                    check(sheet[slot], 'unknown sheet slot');
                    const head = { slot, matrix: this.getTransform() };
                    const { width, height } = this.canvas;
                    if (styled && ((width === 208 && height === 176) || (width === 260 && height === 220))) cached.set(this.canvas, head);
                    else capture(this, head, head.matrix);
                }
            }
            return drawImage.call(this, image, ...args);
        };
    }
    try {
        begin('live', 2);
        for (let i = 0; i < 122; i++) {
            tick(i < 38 ? {x: 0, z: 1, run: true} : i < 76 ? {x: 0, z: -1, run: true} : rest, true);
            if ([24, 41, 62, 82].includes(i)) render();
        }
        check(clips.includes('sprint') && clips.at(-1) === 'idle' && player.direction === 'n', 'rapid turn');
        end();
        for (const [index, heading] of directions.entries()) {
            for (const gait of ['walk', 'run', 'sprint']) {
                const angle = index * Math.PI / 4;
                const strength = gait === 'run' ? .8 : 1;
                const input = { x: Math.cos(angle) * strength, z: Math.sin(angle) * strength, run: gait !== 'walk' };
                for (const support of [0, 1]) {
                    begin([heading, gait, support].join('/'), index);
                    while (contacts.length < 2 + support && tape.length < 180) tick(input);
                    check(contacts.join() === (support ? '1,0,1' : '1,0'), 'contacts ' + contacts);
                    check(animator.direction === heading && animator.animationName === gait, 'heading or gait');
                    if (support) render();
                    for (let n = 0; n < 34; n++) tick(rest);
                    const stop = (gait === 'walk' ? '' : gait + '-') + 'stop' + (support ? '-b' : '');
                    check(clips.includes(stop) && clips.at(-1) === 'idle', 'stop ' + clips);
                    if (support) check(frames.size === 32, 'stride coverage ' + frames.size);
                    end();
                }
            }
        }
        if (manager) {
            begin('jump-spin', 2);
            const widths = [];
            for (let i = 0; i < 170; i++) {
                tick({ ...rest, z: i < 48 ? 1 : 0, jump: i === 12, jumpHeld: i < 30, spin: i === 91 }, true);
                if (player.state === 'spin') widths.push(player.targetPresentation().width);
                if ([25, 55, 100].includes(i)) render();
            }
            check(tape.some(row => !row[5] && row[8] > .5) && player.grounded && widths.length > 0, 'jump and spin ' + clips);
            check(Math.min(...widths) < .5 && Math.max(...widths) > .9, 'static spin ' + widths.slice(0,5));
            end();
        }
    } finally {
        for (const restore of originals) restore();
    }
    await Promise.all(digests);
    return results;
}
