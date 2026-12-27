import { stamp } from './SalonAtlas.js';
import { beam, cityEnabled, halo, lightTier } from '../../../rendering2d/CityLight.js';
import { entranceWater } from '../../../shared/cafe/WetFloor.js';
import { surfacePath } from '../../../rendering2d/SurfaceContact.js';
import { glazedPatch, paintSalonLight } from './SalonSun.js';
import { lamps } from './SalonFurnishings.js';

function inView(camera, x, y, pad) {
    return x > -pad && x < camera.viewportWidth+pad && y > -pad && y < camera.viewportHeight+pad;
}

function bay(ctx, side, depth, unit, images) {
    ctx.save();
    ctx.scale(-side*unit,unit);
    const cool = depth < -96;
    const seed = Math.sin(depth*37+side);
    const size = 1.62 + seed*.17;
    ctx.fillStyle = '#171a2a';
    ctx.fillRect(0,-4.32,.81,4.32);
    ctx.fillStyle = '#b18152';
    ctx.fillRect(.12,-3.96,.6,3.54);
    for (let i=0;i<4;i++) {
        ctx.fillStyle = cool ? (i%2 ? '#31617a' : '#60938c') : (i%2 ? '#9a4f39' : '#bc8745');
        ctx.fillRect(.16,-3.88+i*.86,.52,.76);
    }
    ctx.fillStyle = '#18172b';
    ctx.fillRect(0,-4.37,size,.43);
    for (let k=0;k<6;k++) {
        ctx.fillStyle = k%2 ? '#a64835' : '#e5b069';
        ctx.fillRect(size*k/6,-4.29,size/6,.14);
    }
    halo(ctx,.59,-2.14,1.71,2.52,.46,cool ? 1 : 0);
    if (images.has('mosaic') && depth < -55) {
        const diameter = depth < -120 ? 1.24 : .96;
        stamp(ctx,images,'orrery',.02,-4.96,diameter,diameter);
    }
    ctx.restore();
}

export function cityFloor(ctx, camera, quality, images) {
    const p = camera.pixelsPerUnit;
    if (!cityEnabled || p < 8) return;
    paintSalonLight(ctx, camera, quality);
    const light = lightTier(quality);
    ctx.save();
    const origin = camera.worldToScreen({ x:0,z:0 });
    for (let i=0; i<lamps.length; i++) {
        const [lx,lz] = lamps[i];
        const x = origin.x + lx*p, y = origin.y + lz*p;
        if (!inView(camera,x,y,10*p)) continue;
        const direction = lx>0 ? -1 : 1;
        if (Math.abs(lx)>14 && !light) {
            ctx.save();
            ctx.translate(origin.x-direction*15.68*p,y-1.6*p);
            bay(ctx,-direction,lz,p,images);
            ctx.restore();
        }
        const lean = direction*(.25 + .09*Math.cos(lx*7 + lz));
        const pool = x + lean*3.4*p;
        const stone = lz < -96.48;
        if (stone) halo(ctx,pool,y+1.1*p,3.2*p,3.35*p,.16,1);
        halo(ctx,pool,y+.28*p,4.35*p,1.56*p,.27);
        if (light) continue;
        halo(ctx,x+direction*p*3,y-3*p,7.1*p,5*p,.09,1);
        beam(ctx,x,y-p*4.32,8.5*p,4.3*p,lean,.29);
        halo(ctx,pool,y,.16*p,1.32*p,.27);
        for (let k=0; k<5; k++) {
            const u = .07*Math.sin(lz*4+k*3);
            halo(ctx,pool+u*p,y+p*(.09+k*.18),(.4+u)*p,(stone ? .066 : .038)*p,stone ? .41 : .27);
        }
    }
    for (const mask of entranceWater) {
        const at = camera.worldToScreen(mask);
        if (!inView(camera,at.x,at.y,mask.rx*p)) continue;
        ctx.save();
        surfacePath(ctx,at,mask.rx*p,mask.rz*p);
        ctx.clip();
        halo(ctx,at.x,at.y,mask.rx*p*1.6,mask.rz*p*1.7,.34,1);
        if (!light) glazedPatch(ctx, images, at.x, at.y, mask.rx*p, mask.rz*p);
        for (let i=0;i<9;i++) {
            const k = (i-4)/5;
            const offset = Math.sin(i*7+mask.x)*.22-.4;
            halo(ctx,at.x+offset*mask.rx*p,at.y+k*mask.rz*p,(.32+Math.abs(k)*.25)*p,.049*p,.51);
        }
        ctx.restore();
    }
    ctx.restore();
}
