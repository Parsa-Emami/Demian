import { BufferGeometry } from 'three/src/core/BufferGeometry.js';
import { Float32BufferAttribute } from 'three/src/core/BufferAttribute.js';
import { CatmullRomCurve3 } from 'three/src/extras/curves/CatmullRomCurve3.js';
import { Vector3 } from 'three/src/math/Vector3.js';
import { sculptResident } from './WorldSculpt.js';
import { sheetHeight, hip } from './HeliaRig.js';

const tau = Math.PI * 2;
const clamp = x => Math.max(0, Math.min(1, x));
const skin = 0xffb47c, rose = 0xe5895e, shade = 0x2d272e;
const ink = 0x141119, thread = 0x46363a, silver = 0xe2cbae;

export function sculptHelia(detail = true, profile = null) {
    const positions = [], shades = [], uv = [], influences = [], indices = [];
    const resolution = detail ? 1 : profile ? .55 : .65;
    let parent = 0, child = 0, weight = 0;
    function bind(bone, other = bone, blend = 0) {
        parent = bone;
        child = other;
        weight = blend;
    }

    function point(x, y, z, color, value, texture) {
        positions.push(x, sheetHeight - (profile ? profile.project(y) : y), z);
        const mask = texture ? texture[2] : 0;
        shades.push((color >> 16) / 255 * value, ((color >> 8) & 255) / 255 * value,
            (color & 255) / 255 * value, mask);
        uv.push(texture ? texture[0] / (profile ? 640 : 960) : 0, texture ? texture[1] / (profile ? 960 : 400) : 0);
        influences.push(parent, child, typeof weight === 'function' ? weight(y) : weight);
    }

    function surface(count, columns, put) {
        const first = positions.length / 3;
        const n = Math.max(5, Math.round(columns * resolution));
        for (let k = 0; k < count; k++) {
            for (let j = 0; j < n; j++) {
                put(k, j / n * tau);
                if (!k) continue;
                const a = first + (k - 1) * n + j, c = first + (k - 1) * n + (j + 1) % n;
                indices.push(a, a + n, c, c, a + n, c + n);
            }
        }
    }

    function loft(rings, color, columns = 22, treatment) {
        surface(rings.length, columns, (i, t) => {
            const [y, rx, rz, cx = 0, cz = 0, light = 1] = rings[i];
            const x = Math.sin(t) * rx + cx, z = Math.cos(t) * rz + cz;
            const prop = treatment?.(x, y, z, t, i);
            point(x + (prop?.dx ?? 0), y + (prop?.dy ?? 0), z + (prop?.dz ?? 0),
                color, light * (prop?.light ?? 1), prop?.map);
        });
    }

    function oval(x, y, z, rx, ry, rz, color, count = 14) {
        const rings = [];
        const steps = Math.max(5, Math.floor(count * resolution / 2));
        for (let k = 0; k <= steps; k++) {
            const a = Math.PI * k / steps, r = Math.max(.002, Math.sin(a));
            rings.push([y - Math.cos(a) * ry, rx * r, rz * r, x, z]);
        }
        loft(rings, color, count);
    }

    function line(path, color, radius, sides = 8, hair = false) {
        const curve = new CatmullRomCurve3(path.map(([x, y, z]) => new Vector3(x, sheetHeight - y, z)));
        const segments = Math.max(4, Math.ceil((path.length - 1) * (hair ? 3 : 1.5) * resolution));
        const points = curve.getPoints(segments);
        const { normals, binormals } = curve.computeFrenetFrames(segments, false);
        surface(points.length, sides, (k, a) => {
            const d = k / segments, p = points[k];
            const size = typeof radius === 'function' ? radius(d) : radius;
            const u = normals[k], v = binormals[k];
            const m = size * Math.cos(a), n = -size * Math.sin(a);
            const glint = hair ? .8 + .26 * Math.cos(a * 3 + d * 1.8) + .17 * Math.cos(a * 5 + d)
                + .64 * Math.exp(-(((d - .33) * 10) ** 2)) : 1;
            point(p.x + m * u.x + n * v.x, sheetHeight - p.y - m * u.y - n * v.y,
                p.z + m * u.z + n * v.z, color, glint);
        });
    }

    function buckle(x, y, z, w, h, color, r) {
        const points = [[-1,-1],[1,-1],[1,1],[-1,1],[-1,-1]];
        for (let i = 1; i < points.length; i++) {
            line(points.slice(i - 1, i + 1).map(([a,b]) => [x + a*w, y + b*h, z]), color, r);
        }
    }

    const tools = { bind, loft, line, oval, buckle, detail };
    if (profile) sculptResident(profile,tools);
    else heliaBody(tools);
    const mesh = new BufferGeometry();
    mesh.setAttribute('position',new Float32BufferAttribute(positions,3));
    mesh.setAttribute('shade',new Float32BufferAttribute(shades,4));
    mesh.setAttribute('uv',new Float32BufferAttribute(uv,2));
    mesh.setAttribute('influence',new Float32BufferAttribute(influences,3));
    mesh.setIndex(indices);
    mesh.computeVertexNormals();
    return mesh;
}

function heliaBody({ bind, loft, line, oval, buckle, detail }) {
    bind(1, 0, y => clamp((y - 200) / 19));
    loft([[144,14,13],[148,30,18],[155,35,19],[169,32,22,0,1],[181,31,23,0,1],
        [199,27,19],[207,29,21,0,0,.88],[211,30,21],[216,27,19,0,0,.83],[223,26,17]], 0x28232b, 40,
        (x,y,z,t) => ({ light: .91 + .09 * Math.cos(t * 18), map: [96 + x, y, .63 * clamp((z - 4) / 12)] }));
    bind(1);
    loft([[120,13,13],[140,11,12],[146,14,13],[150,18,16],[153,15,16,0,2],[159,3,3,0,17]],skin);
    line([[-13,142,3],[-10,147,12],[3,153,19],[12,147,11],[13,142,3]],ink,1.08);
    oval(3,155,20,2.4,3.8,1.6,silver);
    oval(3,155,21,1.4,2.5,1.1,0x76513a);
    for(const y of [168,177,186]) oval(0,y,24,1.25,1.25,1.3,0xbaa28f,9);

    bind(0);
    loft([[219,27,18],[226,31,21],[241,38,24,0,-1],[253,38,23,0,-1],[263,31,19],[272,16,12],[274,1,1]],shade,28,
        (x,y,z,t)=>({light:.94+.06*Math.sin(6*t+y*.06),map:[96+x,y,.46*clamp((Math.abs(z)-5)/14)]}));
    loft([[214,28,21],[215,31,22],[217,31,22,0,0,.76],[225,32,23,0,0,.76],[227,31,23]],0x16131b,32);
    buckle(0,221,23.7,9,5.3,silver,1.4);
    line([[-9,221,24],[0,221,24]],silver,.81);
    for (const sign of [-1,1]) {
        const arm = sign === -1 ? 3 : 8, leg = arm + 2;
        for(const z of [-1,1]) oval(sign*17,221,z*19,2.4,8.2,2.3,0x393038,10);
        bind(arm,arm+1,y=>clamp((y-184)/20));
        const sleeve = [[146,2,2,28],[150,9,10,31],[158,12,13,34],[173,11,12,38],
            [187,11,12,42],[192,13,13,43],[198,12,12,44],[205,14,14,44],
            [209,15,14,44,0,.78],[214,12,12,44],[218,10,10,44,0,.8]];
        loft(sleeve.map(([y,w,h,x,...tail])=>[y,w,h,sign*x,...tail]),0x2c252d,20,
            (x,y,z,t)=>({dy:Math.sin(t*2+y*.16)*(y>185?1.9:.7),light:.96+.085*Math.cos(4*t-y*.09)}));
        bind(arm+1);
        const wrist=sign*44;
        loft([[211,11.8,11.8,wrist],[217,11,11,wrist],[219,10,10,wrist]],ink);
        loft([[215,7,8,wrist],[224,6,6,wrist],[231,7,8,wrist],[239,7.4,8.4,wrist-sign,2],
            [245,5,6,wrist-2*sign,3],[247,1,2,wrist-2*sign,3]],skin,16);
        oval(wrist-5*sign,234,7,3.3,6.6,4,0xffbb81,10);
        for(let i=0;i<4;i++)oval(wrist,242-i*.46,7-i*3.4,5.5,4,2.5,i===3?rose:skin,9);
        if (detail) {
            line([[wrist-sign*5,231,8],[wrist-sign*6,234,9],[wrist-sign*4,238,9]],0xca805e,.72,6);
            for (const z of [-2.7,.65,4]) {
                line([[wrist+sign*5.8,240,z],[wrist+sign*4.1,244,z],[wrist+sign*2,245,z]],0xbc775e,.5,6);
            }
        }
        if(sign===1){
            loft([[220,7.6,8,wrist],[226,7.7,8,wrist]],ink,16);
            oval(wrist+7.5,223,1,2,5.9,5.9,silver);
            if (detail) {
                oval(wrist+7.8,223,6.7,1.3,1.2,1.1,silver);
                oval(wrist+9.8,223,1,.6,1.05,1.05,0xe8b979);
                for (const y of [220.4,225.6]) {
                    line([[wrist-4,y,7],[wrist,y,8.2],[wrist+5,y,6]],0x9a7854,.52,6);
                }
            }
            oval(wrist+8.7,223,1,1.2,4.4,4.4,0x1d1928);
            line([[wrist+10,220,1],[wrist+10,223,1],[wrist+10,223,4]],silver,.5,6);
        }

        bind(leg,leg+1,y=>clamp((y-283)/40));
        const trousers=[[231,9,13,hip,0],[244,20,21,17,0],[254,22,23,18,-1],
            [265,22,22,19,0],[279,22,22,20,0],[297,22,21,21,0],[305,20.8,21,22,1],
            [318,21,20,23,0],[329,21.5,21,24,0],[343,22,21,25,-1],[348,23,23,25,-1],
            [352,20,21,25,0,.78],[359,23,22,25,.5],[365,20,21,25,0,.74],[372,19,19,25,0]];
        loft(trousers.map(([y,w,h,x,...tail])=>[y,w,h,x*sign,...tail]),0x302a31,28,
            (x,y,z,t)=>{const a=t*5+y*.046*sign,b=t*2-y*.075;
                const l=1.6*Math.sin(a)+.9*Math.sin(b);
                return {dx:l*Math.sin(t),dz:l*Math.cos(t),dy:(y>320?3:1.6)*Math.sin(b),
                    light:.88+.15*Math.sin(a)+.11*Math.sin(b),map:[96+x,y,.35*clamp((Math.abs(z)-5)/14)]};
            });
        bind(leg+1);
        const mid=25*sign;
        loft([[360,19,19,mid],[363,21,20,mid],[367,20,20,mid],[372,19,19,mid]],0x201c24,24);
        bind(leg+2);
        loft([[366,15,17,mid],[374,19,20,mid,2],[378,20,25,mid,7],[382,21,29,mid,10],
            [387,21,29,mid,10],[390,20,29,mid,10]],0x211c23,24);
        loft([[385,21,29,mid,10],[387,22,30,mid,10],[390,22,30,mid,10,1.6],[395,22,30,mid,10],[396,1,1,mid,10]],ink,24);
        line([[mid-15,382,24],[mid-9,376,20],[mid+8,376,20],[mid+15,382,24]],thread,2.2);
        buckle(mid,377,23,4,1.6,0xb9987b,.8);
        for (const z of [-8,1,10,19,28]) {
            const w = z > 22 || z < -6 ? 11 : 14;
            line([[mid-w,395,z],[mid,395,z+2],[mid+w,395,z]],0x312932,1.35,6);
        }
        line([[mid-11,380,30],[mid,381,36],[mid+11,380,30]],0x856655,1.15);
        bind(0);
    }

    bind(2);
    loft([[21,3,3],[31,26,27],[44,40,41],[60,47,45],[77,49,46],[90,49,45,0,1],
        [99,48,44,0,2],[107,45,42,0,3],[114,40,39,0,3],[120,33,35,0,4],
        [125,25,29,0,6],[130,15,20,0,10],[132,6,11,0,12],[133,.1,.1,0,12]],skin,48,
        (x,y,z) => ({ dz:3.7*Math.exp(-((x*x)/56+((y-100)**2)/50)),
            map:[96.5+x*(.82+.135*clamp((109-y)/12)),y,clamp((z-5)/14)*clamp((129-y)/6)*clamp((50-Math.abs(x))/11)] }));
    for (const sign of [-1,1]) {
        oval(sign*48,100,2,9,12,8,skin);
        oval(sign*51,100,7,4,7,4,rose);
    }
    hairStyle(oval,line,detail);
    if (detail) {
        bind(1,0,y=>clamp((y-200)/19));
        for (const s of [-1,1]) {
            line([[s*28,152,11],[s*27,169,15],[s*24,189,15],[s*25,201,14],[s*21,214,13]],0x372e32,1,6);
            bind(0);
            line([[s*32,227,10],[s*27,237,17],[s*19,247,20]],0x58413a,1.1,6);
            bind(1,0,y=>clamp((y-200)/19));
        }
    }
}

function hairStyle(oval,line,detail) {
    oval(0,66,-12,64,57,56,0x291d21,32);
    oval(0,88,-27,62,52,42,0x291b1e,30);
    function lock(path,width,tint=0x422a25) {
        line(path,tint,d=>width*(.32+.82*Math.sin((.12+d*.88)*Math.PI))*clamp((1-d)*6)+.04,12,true);
    }
    for(let i=0;i<=10;i++){
        const a=-1.42+i*.284, x=Math.sin(a),z=-Math.cos(a);
        const wave=5*Math.cos(i*3.46), dy=4*Math.sin(i*1.57);
        const top=[10,20,39,65,87,104,121,133];
        const radius=[3,32,55,61,63,59,48,57];
        lock(top.map((y,j)=>{
            const w=Math.sin(.37+i*.72+j*1.46)*9;
            return [x*radius[j]-w*z,y+dy*j/7,z*radius[j]+w*x-5];
        }),12.4+wave*.3,[0x412a28,0x362322,0x482e28][i%3]);
    }
    for(const s of [-1,1]){
        const curve=(p,w,col)=>lock(p.map(([x,y,z])=>[s*x,y,z]),w,col);
        for(let i=0;i<5;i++){
            const angle=.05+i*.345, phase=Math.sin(4*i+s*.74);
            const path=[[22,55,-11],[53,67,0],[66,86,8],[64,104,2],[56,115,-5],[61,126,-4],[71,124,3],[74,115,8]];
            const cs=Math.cos(angle),sn=Math.sin(angle);
            curve(path.map(([r,y,z],j)=>[cs*r+sn*z,y+phase*6+1.6*i+4*Math.sin(j+i*1.6),-sn*r+cs*z]),8.85,i%2?0x372321:0x432924);
        }
        curve([[2,13,1],[33,24,1],[57,53,4],[67,85,9],[61,117,6],[47,128,3],[58,138,4]],13);
        curve([[0,15,0],[30,25,22],[56,49,20],[59,79,16],[74,94,13],[76,110,11],[68,116,10]],12,0x36201e);
        curve([[14,55,-16],[50,70,-8],[65,100,-10],[58,122,-9],[45,130,-6],[49,142,-6]],14,0x301f20);
        curve([[3,11,6],[37,25,12],[57,44,18],[65,63,23],[76,73,28],[83,65,21]],10,0x513129);
        curve([[21,40,26],[46,66,22],[58,89,11],[62,102,5],[72,110,14],[77,104,16]],10,0x422924);
    }
    lock([[9,18,33],[-6,18,36],[-28,28,43],[-43,49,44],[-52,67,40],[-70,78,28],[-82,75,27]],16,0x482e28);
    lock([[10,24,27],[-13,19,20],[-36,33,23],[-53,61,23],[-61,82,27],[-78,88,26]],13,0x322122);
    lock([[9,31,40],[-4,34,48],[-15,47,51],[-24,61,50],[-42,71,44],[-54,72,37],[-65,65,34]],9,0x56352a);
    lock([[8,31,36],[23,28,40],[37,41,43],[45,62,39],[53,76,32],[62,82,29],[69,78,26]],14,0x482922);
    lock([[10,22,20],[30,21,27],[48,36,29],[59,59,28],[70,72,30],[80,69,27]],11,0x57352c);
    lock([[12,21,34],[-12,23,43],[-29,43,52],[-38,58,50],[-51,64,48],[-59,60,44]],4,0x714433);
    lock([[-8,14,24],[-32,31,34],[-45,49,42],[-57,60,43],[-70,58,33],[-73,51,29]],5,0x58352a);
    lock([[20,19,32],[43,39,35],[52,64,37],[59,77,32],[74,78,27],[80,69,20]],6,0x563325);
    lock([[-49,45,21],[-55,74,28],[-65,86,19],[-70,102,12],[-65,110,13]],6,0x613b29);
    if (detail) {
        for(const s of [-1,1]) {
            for(let i=0;i<3;i++) {
                const f = i*3;
                const path = [[s*(8+f),25+f,39],[s*(28+f),31+f,43],[s*(47+f),54+f,44],
                    [s*(65+f),70+f,36],[s*(79+f),68+f,28],[s*(87+f),57+f,20]];
                line(path,i===1?0x885138:0x5e3429,d=>.1+(i===1?1.6:2.7)*Math.sin(Math.PI*d),6,true);
            }
            lock([[s*52,49,26],[s*67,78,27],[s*79,89,18],[s*80,101,14],[s*73,115,17],[s*62,107,16]],6,0x563127);
            lock([[s*12,32,-46],[s*39,54,-58],[s*46,76,-53],[s*43,96,-59],[s*54,117,-51],[s*67,110,-40]],7,0x533024);
            line([[s*12,90,45],[s*16,85,44],[s*22,83,42],[s*30,84,38],[s*35,81,35]],
                0x28171b,d=>.16+1.6*Math.sin(Math.PI*d),6);
            const x = s*19+3.1;
            const z = 1+45*Math.sqrt(1-(x/49)**2);
            oval(x,89,z+.38,1.8,2,1.3,0xfff5df,8);
            oval(x-4,96,z+.95,1,1,.75,0xf1ad64,7);
        }
    }
    lock([[10,28,31],[5,18,26],[-16,11,10],[-33,18,-1],[-43,32,-4]],10,0x432821);
}
