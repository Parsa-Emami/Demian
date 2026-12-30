const glyphs={
    A:[14,17,17,31,17,17,17],B:[30,17,17,30,17,17,30],C:[15,16,16,16,16,16,15],
    D:[30,17,17,17,17,17,30],E:[31,16,16,30,16,16,31],F:[31,16,16,30,16,16,16],
    G:[15,16,16,23,17,17,15],H:[17,17,17,31,17,17,17],I:[31,4,4,4,4,4,31],
    J:[7,2,2,2,2,18,12],K:[17,18,20,24,20,18,17],L:[16,16,16,16,16,16,31],
    M:[17,27,21,21,17,17,17],N:[17,25,21,21,19,17,17],O:[14,17,17,17,17,17,14],
    P:[30,17,17,30,16,16,16],Q:[14,17,17,17,21,18,13],R:[30,17,17,30,20,18,17],
    S:[15,16,16,14,1,1,30],T:[31,4,4,4,4,4,4],U:[17,17,17,17,17,17,14],
    V:[17,17,17,17,17,10,4],W:[17,17,17,21,21,21,10],X:[17,17,10,4,10,17,17],
    Y:[17,17,10,4,4,4,4],Z:[31,1,2,4,8,16,31],
    0:[14,17,19,21,25,17,14],1:[4,12,4,4,4,4,14],2:[14,17,1,2,4,8,31],
    3:[30,1,1,14,1,1,30],4:[2,6,10,18,31,2,2],5:[31,16,16,30,1,1,30],
    6:[14,16,16,30,17,17,14],7:[31,1,2,4,8,8,8],8:[14,17,17,14,17,17,14],
    9:[14,17,17,15,1,1,14],'/':[1,1,2,4,8,16,16],'-':[0,0,0,31,0,0,0],
    ' ':[0,0,0,0,0,0,0],'.':[0,0,0,0,0,12,12],':':[0,4,4,0,4,4,0],
    '>':[16,8,4,2,4,8,16],'<':[1,2,4,8,4,2,1],'+':[0,4,4,31,4,4,0],
    '&':[12,18,20,8,21,18,13],'*':[0,17,10,31,10,17,0],
};
const span=text=>text.length*6-1;

function lettering(text,x,y,w,h,bold) {
    const path=new Path2D();
    const sx=w/span(text);
    const sy=h/7;
    for (let i=0;i<text.length;i++) {
        const glyph=glyphs[text[i]];
        for (let j=0;j<7;j++) for (let k=0;k<5;k++) {
            if (!(glyph[j]&(16>>k))) continue;
            const x0=Math.round(x+(i*6+k)*sx);
            const y0=Math.round(y+j*sy);
            const x1=Math.round(x+(i*6+k+1)*sx);
            const y1=Math.round(y+(j+1)*sy);
            path.rect(x0-bold,y0-bold,x1-x0+bold*2,y1-y0+bold*2);
        }
    }
    return path;
}

export function label(c,text,x,y,color,width=Infinity,height=15,center=false) {
    const w=Math.min(width,Math.round(span(text)*height*.168));
    c.fillStyle=color;
    c.fill(lettering(text,center?x-w/2:x,y,w,height,0));
}

export function logo(c,text,x,y) {
    const width=Math.min(570,span(text)*18);
    const shape=lettering(text,x-width/2,y,width,98,Math.min(4,Math.floor((width/span(text)-6)/2)));
    c.save();
    c.lineJoin='round';
    for (const [offset,line,color] of [[6,27,'#e94294'],[6,20,'#241638'],[1,15,'#060922'],[0,4,'#412237']]) {
        c.save();
        c.translate(0,offset);
        c.strokeStyle=color;
        c.lineWidth=line;
        c.stroke(shape);
        c.restore();
    }
    c.strokeStyle='#100e25';
    c.lineWidth=9;
    c.stroke(shape);
    c.clip(shape);
    const wash=c.createLinearGradient(0,y-4,0,y+102);
    wash.addColorStop(0,'#fff1a4');
    wash.addColorStop(.06,'#ffd952');
    wash.addColorStop(.59,'#ffc12b');
    wash.addColorStop(1,'#ff8e11');
    c.fillStyle=wash;
    c.fillRect(x-320,y-5,640,110);
    c.fillStyle='#fff4bf50';
    for (let i=0;i<160;i++) for(let j=0;j<27;j++) c.fillRect(x-320+i*4,y-3+j*4,2,1);
    c.fillStyle='#bd402e22';
    for (let i=0;i<160;i++) c.fillRect(x-320+i*4,y-3,1,107);
    c.restore();
}

export function persian(c,name,x,y) {
    const glyph=document.createElement('canvas');
    glyph.width=144; glyph.height=62;
    const g=glyph.getContext('2d');
    g.textAlign='center';
    g.direction='rtl';
    g.font='900 45px Vazir, sans-serif';
    const bounds=g.measureText(name);
    const center=Math.round((glyph.height+bounds.actualBoundingBoxAscent-bounds.actualBoundingBoxDescent)/2);
    g.fillStyle='#fa438c';
    g.fillText(name,72,center,138);
    c.save();
    c.imageSmoothingEnabled=false;
    c.drawImage(glyph,x-180,y-77,360,155);
    c.restore();
}
