export const ink = '#140f19', gold = '#edbe65', rim = '#ffdbac74', seam = '#120e1c88', ivory = '#fff0d6';
export const mix = (a,b,t) => [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
export const angle = (a,b) => Math.atan2(a[0]-b[0],b[1]-a[1]);
export const distance = (a,b) => Math.hypot(a[0]-b[0],b[1]-a[1]);

const outlines = new Map(), shades = new Map(), clothGradients = new Map();

export function outline(d) {
    if (typeof d !== 'string') return d;
    if (!outlines.has(d)) outlines.set(d,new Path2D(d));
    return outlines.get(d);
}

export function paintBox(ctx) {
    function at([x,y],rotation,fn) {
        ctx.save();
        ctx.translate(x,y);
        ctx.rotate(rotation);
        fn();
        ctx.restore();
    }
    function path(d,fill,edge=ink,width=.88) {
        const shape=outline(d);
        if (fill) {
            ctx.fillStyle = fill;
            ctx.fill(shape);
        }
        if (edge) {
            ctx.lineWidth = width;
            ctx.strokeStyle = edge;
            ctx.stroke(shape);
        }
        return shape;
    }
    const line = (d,color=seam,w=.65) => path(d,null,color,w);
    const wash = (d,color=seam) => path(d,color,null);
    function mask(shape,fn) {
        ctx.save();
        ctx.clip(outline(shape));
        fn();
        ctx.restore();
    }
    function dot(x,y,r,color,edge) {
        ctx.beginPath();
        ctx.arc(x,y,r,0,Math.PI*2);
        ctx.fillStyle = color;
        ctx.fill();
        if (edge) {
            ctx.lineWidth = .55;
            ctx.strokeStyle = edge;
            ctx.stroke();
        }
    }
    function cloth(radius,color,reverse=false) {
        if (!shades.has(color)) {
            const rgb=[1,3,5].map(i=>parseInt(color.slice(i,i+2),16));
            const tone=(scale,r,g,b)=>'rgb('+rgb.map((v,i)=>Math.round(v*scale+[r,g,b][i])).join(',')+')';
            shades.set(color,[tone(.58,7,3,6),tone(.95,28,21,17),tone(1,6,4,2),tone(.8,2,2,4),tone(.5,0,0,4)]);
        }
        const span=reverse?-radius:radius;
        const key=color+'/'+span;
        const cached=clothGradients.get(key);
        if (cached) return cached;
        const gradient=ctx.createLinearGradient(-span,0,span,0);
        const tones=shades.get(color);
        gradient.addColorStop(0,tones[0]);
        gradient.addColorStop(.14,tones[1]);
        gradient.addColorStop(.43,tones[2]);
        gradient.addColorStop(.76,tones[3]);
        gradient.addColorStop(1,tones[4]);
        if (clothGradients.size>=256) clothGradients.delete(clothGradients.keys().next().value);
        clothGradients.set(key,gradient);
        return gradient;
    }
    return {ctx,at,path,line,wash,mask,dot,cloth};
}

const yarn = Array.from({length:17},(_,i)=>'M'+(i-8)*1.6+' -7q-.8 10 .2 17t-.5 23').join('');
const check = Array.from({length:6},(_,i)=>'M'+(i-3)*4.15+' -7v35M-9 '+(i*4.15-1)+'h18').join('');

export function stitch({ctx,line},plaid) {
    if (plaid) {
        line(check,'#130d23bc',2.24);
        line(check,'#24142194',.63);
    } else {
        line(yarn,'#0d071241',.76);
        ctx.translate(.47,0);
        line(yarn,'#ffd9a927',.4);
        ctx.translate(-.47,0);
    }
}
