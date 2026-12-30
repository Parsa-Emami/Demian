import { chestPanels, hemDetails } from './tailoring.mjs';
import { ink, gold, rim, seam, ivory, mix, stitch } from './cloth.mjs';
import { leftWrist } from '../../resources/js/game/rendering2d/ClassicDetails.js';

const pleats=[-.79,-.56,-.27,.05,.31,.59,.79];
const gathers=[-.64,-.19,.26,.62];

export function skirt(box,a,p) {
    const {ctx,path,line,mask}=box;
    const {hip:[x,y],legs}=p;
    const lace=box.cut.folds==='pleat';
    const wind=p.fabric??p.flutter??0;
    const low=Math.max(...legs.map(row=>row[4][1]));
    const sweep=p.frontal?0:Math.min(11,Math.max(0,p.angle)*14+(p.stepping?3:0));
    const hem=legs.map(([,sign,,knee,ankle])=>{
        const [u,v]=mix(knee,ankle,lace?.91:.86);
        return [u+(p.frontal?sign*1.1:0),Math.min(low+1.4,v)];
    });
    if(hem[0][0]>hem[1][0]) hem.reverse();
    const [l,r]=hem;
    const skirtWidth=Math.max(0,(lace?29:22)-(r[0]-l[0]))*.5;
    const left=l[0]-skirtWidth-1.45*p.sway-sweep*(.38+.44*wind);
    const right=r[0]+skirtWidth+2-1.1*p.sway;
    const aY=l[1]-1.3*p.lift-sweep*(.28+wind*.35);
    const bY=r[1]+.76*p.lift;
    const spread=right-left;
    const [, , ,lowest]=legs[0][3][1]>legs[1][3][1]?legs[0]:legs[1];
    const drape=Math.min(low+1.4,Math.max(y+2,(aY+bY)*.5+4));
    const fall=Math.max(drape,lowest[1]+6);
    const tension=Math.min(1,(fall-drape)/7);
    const center=left+spread*.55;
    const peak=center+(Math.max(left+spread*.26,Math.min(right-spread*.26,lowest[0]))-center)*tension;
    const hemLine=(shape,dy)=>{
        shape.quadraticCurveTo(left+(peak-left)*.52,fall+dy,peak,fall-.82+dy);
        shape.quadraticCurveTo(peak+(right-peak)*.59,fall+1.4+dy,right,bY+dy);
    };
    const outer=legs.map(leg=>leg[3][0]);
    const back=Math.min(x-10,Math.min(...outer)-5)-sweep;
    const front=Math.max(x+10,Math.max(...outer)+5);
    const panel=new Path2D();
    panel.moveTo(x-9,y-5);
    panel.bezierCurveTo(x-11,y+3,back,y+(aY-y)*.57,left,aY);
    hemLine(panel,0);
    panel.bezierCurveTo(front,y+(bY-y)*.31,front,y+(bY-y)*.19,x+9,y-5);
    panel.closePath();
    const tone=ctx.createLinearGradient(left,0,right,0);
    for(const [t,color] of [[0,'#1b1420'],[.18,lace?'#473442':'#373442'],[.45,a.pants],[.71,lace?'#201823':'#15141d'],[1,'#100d17']]) tone.addColorStop(t,color);
    path(panel,tone,ink,1.17);
    mask(panel,()=>{
        for(const t of (lace?pleats:gathers)) {
            const start=x+t*10, end=left+(t+1)*spread*.5+1.52*p.hem*Math.sin(t*5)-(lace?0:spread*.39);
            const curve=lace?.28:.66;
            const fold=new Path2D();
            fold.moveTo(start,y-1);
            fold.quadraticCurveTo(start+(end-start)*curve,(y+fall)*.59-y*.18,end,fall+2);
            fold.lineTo(end+spread*.093,fall+2);
            fold.quadraticCurveTo(start+(end-start)*(curve+.04),(y+fall)*.54-y*.08,start,y-1);
            fold.closePath();
            path(fold,'#100d18a8',null);
            const edge=new Path2D();
            edge.moveTo(start-.5,y+2);
            edge.quadraticCurveTo(start+(end-start)*curve-.7,(y+fall)*.59-y*.18,end-.7,fall+2);
            line(edge,lace?'#c7937552':'#cfadc13c',lace?.57:.48);
        }
        const seamLine=new Path2D();
        seamLine.moveTo(left,aY-1.6);
        hemLine(seamLine,-1.6);
        line(seamLine,'#c7a28c4c',.48);
    });
}

function label({ctx},p,text,x,y,size,color=ivory,maxWidth=17) {
    ctx.save();
    ctx.translate(x,y);
    ctx.scale(p.side,1);
    ctx.font='bold '+size+'px sans-serif';
    ctx.fillStyle=color;
    ctx.textAlign='center';
    ctx.direction='ltr';
    ctx.fillText(text,0,0,maxWidth);
    ctx.restore();
}

function crest(box,a,p) {
    const {ctx,line,wash,path,dot}=box;
    if (p.rear) {
        if (a.slug==='amirreza') {
            path('M0 4L1.56 7.07L5 7.54L2.41 10L3.23 13.45L0 11.6L-3.23 13.45L-2.41 10L-5 7.54L-1.56 7.07Z',ivory,ink,.5);
        } else if(a.emblem) {
            label(box,p,a.slug==='arsal'?'RETRO':'DEMIAN',0,11.02,3.54);
            if(a.slug==='arsal') label(box,p,'MIND',0,14.33,3.54);
            ctx.translate(0,a.slug==='arsal'?3.52:0);
            wash('M-3.5 13h1v1h-1v1h-1v1h-1v3h1v-1h1v2h2v-1h-1v-1h5v1h-1v1h2v-2h1v1h1v-3h-1v-1h-1v-1h-1v-1h1v-1h-1v1h-1v1h-3v-1h-1v-1h-1ZM-2.5 15h1v1h-1ZM1.5 15h1v1h-1Z',ivory);
            wash('M-2.8 15.5h1.7v1.15h-1.7ZM1.1 15.5h1.7v1.15H1.1Z',ink);
        }
    } else if (a.chest==='demian'||a.slug==='setayesh') {
        label(box,p,'DEMIAN',0,12.31,3.87,ivory,p.frontal?11.94:12.9);
    } else if(a.slug==='mobina') {
        const sign=p.side;
        label(box,p,'MEOW!',-2.33*sign,8.44,2.83,ivory,5.89);
        label(box,p,'CATS',-2.33*sign,11.53,2.35,ivory,5.31);
        label(box,p,'SQUAD',-2.33*sign,14.93,2.08,ivory,5.54);
        ctx.scale(sign*.76,1);
        path('M1 7L.4 4.7L2.81 6H5.91L8.26 4.4L8 9Q4 14 1 9Z',ivory,ink,.64);
        path('M1.54 11H7.67L8 15.3H.8Z','#f19335',ink,.65);
        wash('M1.48 15.6H7L6.84 18.39H4.57L4.1 16.8L3.6 18.39H1.39Z','#99aac6');
        dot(2.67,8.02,1.19,gold,ink);
        dot(5.96,8.02,1.19,gold,ink);
        line('M3.3 13H6.26','#8b2437',1.22);
    } else if(a.shorts) {
        wash('M-5 6L-1 5L1 6L4 6L6 15L1 16L-5 14Z','#6e432d');
        wash('M-5 10Q0 1 5 8L4 13L2 14L1 10L0 15L-3 14L-2 12L-5 14Z','#cdc2a9');
        wash('M-.34 4.9L2.08 9.77L.48 9.2L2.21 11.3L.61 10.9L.15 14.5L-.54 12.43L-1.64 10.46L-.39 10.71L-1.73 8.3L-.65 8.83Z',ink);
        label(box,p,'FEAR OF GOD',0,17.74,1.66,ivory,10.19);
    } else if(a.chest==='strokes') {
        ctx.scale(p.side,1);
        line('M-6.1 12L-3.3 14.6L-3.5 16.2M5.4 17.5L4.48 15.8','#bc2934',.98);
        line('M-5.9 8L-4.66 9.15L-3.27 8.04M3.8 10L-.2 19.82M-.28 17.24L-2 19.36','#c3b2a1',.62);
        line('M2.32 11.36Q3 7.81 5.8 12.71M2.48 12.3Q3.91 10.19 5.5 13.35M3 13.05L3.98 14.08','#fff4d698',.62);
    } else if(a.slug==='yalda') {
        label(box,p,'Club',4*p.side,9.29,2.13,ivory,4.88);
        label(box,p,'Sports',4*p.side,11.65,2.07,ivory,5.1);
    }
}

function trim(box,a,p) {
    const {ctx,at,path,wash,line,dot,cloth,mask}=box;
    const ivoryCollar=a.collar==='ivory';
    const turtle=/^(mohana|mobina|dandelox|elaheh)$/.test(a.slug);
    if (p.rear) {
        chestPanels(box,a,p);
        if(a.collar) path('M-6.4 -.8Q.12 1.52 6.4 -.8L6.7 3.4Q.71 5.98 -6.73 3.38Z',ivoryCollar?ivory:a.coat,seam,.77);
        if(a.hood) {
            path('M-11 0Q-4 -5 0 -3Q8 -5 11 0Q8.2 6.79 0 8Q-12 5 -11 0Z',cloth(10,a.coat));
            line('M-10 -.23Q-2 7.72 9 1',rim,.67);
        }
        return;
    }
    if(turtle) {
        const cowl=path('M-6.7 -3.1Q-.22 -.2 6.7 -3.04L7.43 3.49Q1.5 7.31 -7.55 3.33Z',cloth(7.5,a.coat));
        mask(cowl,()=>stitch(box,false));
        line('M-6.41 2.71Q-.54 6.28 5.98 3.09',rim,.56);
    } else if (a.hood) {
        path('M-10.86 .28Q-12.47 -3 -9 -3Q-6 -4.7 0 1.69Q5 -3 9 -3L11 .16Q10 5 0 9Q-9 5 -10.86 .28Z',cloth(9,a.coat));
        line('M-9 .04L-1 6.39L7.6 .37','#f69748a1',.68);
        for (const sign of [-1,1]) at([sign*3,5.21],.28*p.sway+sign*.17*p.hem,()=>{
            dot(0,0,.79,ink,gold);
            const end=sign===1?6.6:8;
            line('M0 0Q-.72 3 0 7',ink,1.18);
            line('M-.34 .6Q-.93 3.43 -.4 6.97',rim,.43);
            ctx.translate(0,end);
            path('M-.52 -.5H.52V1.25H-.52Z','#de9d69',ink,.42);
        });
        path('M-9.16 22.54L-6.09 16.4H6.2L9.28 22.42Q.16 25.52 -9.16 22.54Z',a.coat,ink,.73);
        line('M-8.28 22L-5.67 17M6 17.44L8.58 22',rim,.53);
    } else if(a.collar) {
        const polo=a.collar==='polo';
        const zip=a.collar==='zip';
        if (ivoryCollar) {
            path('M-7.03 .04L0 10.43L7 -.18Z',ivory,seam,.57);
            line('M-7.61 2.41L.04 11.54L7.22 2.4','#8a192d',1.51);
        } else {
            const end=polo?11:zip?14:a.slug==='sadro'?5:24;
            ctx.fillStyle=seam;
            ctx.fillRect(-.9,3,1.62,end-3);
            if(zip) {
                line('M-.58 4V14',ivory,.61);
                dot(.11,6.53,.81,gold,ink);
            } else {
                for(let y=8;y<end;y+=4.5) dot(-.14,y,.61,a.slug==='marjan'?gold:ivory,seam);
                if(a.slug==='marjan') dot(-.1,10.32,1.02,'#f8e6bf',gold);
            }
        }
        path('M-4.68 .03H4.44L.22 6.23Z',a.slug==='ainaz'?ink:a.skin,ink,.58);
        path('M-5.61 -1.65L-7.2 2.66L-3.44 7.09L.18 4.76L3.71 7.38L7.28 2.5L5.41 -1.41L.23 4.44Z',ivoryCollar?ivory:a.coat,seam,.8);
        line('M-5.63 -.26L-6.31 2.2L-3.34 6.31M4.49 -.15L1.33 4.4',rim,.66);
    } else {
        const low=a.bag || a.slug==='negar';
        path(low?'M-6.2 -1H6.38L7.61 7.08Q0 8.56 -7.61 7.2Z':'M-6.2 -.86H6.28Q.34 8.21 -6.2 -.86Z',a.skin,seam,.75);
        line(low?'M-6.52 7.83Q0 9.41 6.42 7.75':'M-5.68 1Q.37 7.02 5.63 .87',rim,.56);
    }
    chestPanels(box,a,p);
    if (a.chain || a.apron) at([0,1.48],(p.swing??0)*.087,()=>{
        const metal=a.chain==='cross'||a.apron?'#ddd7d2':gold;
        line('M-5.1 .95Q-.2 10.48 5.1 .91',seam,1.53);
        line('M-5.1 .95Q-.2 10.48 5.1 .91',metal,.73);
        at([0,5.63],.22*p.sway,()=>{
            if(a.chain==='cross') {
                line('M0 0V6M-1.74 2.13H1.74',ink,1.83);
                line('M0 0V6M-1.74 2.13H1.74',metal,1.1);
            } else dot(0,0,1.05,metal,ink);
            dot(-.28,.04,.32+.43*p.shine,'#fff9e2');
        });
    });
    if(a.slug==='arsal') at([0,4],p.sway*.24,()=>{
        const tie=path('M-1.82 0H1.82L.99 3L2.36 17.57L.15 20.48L-2.43 17.61L-.83 3Z','#681d27',ink,.75);
        mask(tie,()=>{
            line('M-3 5L3 2M-3 9L3 6M-3 13L3 10M-3 17L3 14M-3 21L3 18',gold,1.22);
            line('M-3 5L3 9M-3 9L3 13M-3 13L3 17M-3 17L3 21',ivory,.64);
        });
    });
}

function apron(box,p) {
    const {path,line,dot,cloth,at}=box;
    if(p.rear) {
        line('M-7.88 -.2L6.9 21M7.88 -.2L-6.9 21','#785e4c',2.93);
        line('M-7.88 -.2L6.9 21M7.88 -.2L-6.9 21','#c9ad84',.54);
        path('M0 7.41L2.51 10.04L.14 12.59L-2.55 10.06Z',ink,ivory,.68);
        line('M-11 21.57H11','#886c52',2.39);
        at([0,21],(p.swing??0)*.17,()=>{
            path('M0 0C-8.79 -2.91 -6.53 5.33 0 1C6.16 4.4 9.15 -3 0 0Z','#725549');
            line('M-.4 1L-2.19 12M1 .5L4.24 9.79','#735748',1.85);
        });
        return;
    }
    for (const sign of [-1,1]) at([6.7*sign,0],.07*sign,()=>{
        path('M-1.57 0H1.53V10.43H-1.49Z','#89654a');
        dot(.04,4.35,1.21,ink,ivory);
        dot(-.57,3.8,.37+p.shine*.38,ivory);
        path('M-1.58 5.98H1.62V8.17H-1.58Z',null,ivory,.72);
    });
    at([0,8],(p.swing??0)*.065,()=>{
        path('M-7.46 0H7.49L10.57 13L12.21 30.1Q.42 33.04 -12.37 30.1L-10.65 13Z',cloth(12,'#644c3c'));
        line('M-8.34 10.85L-6.92 4.82M5.97 4.94L7.51 11.39M-9.78 28.78L-8.64 20.48','#c89e7a70',.54);
        line('M-7.02 .97H7M-10.17 12.3H10.6M-11.56 29.32Q.19 31.7 11.21 29.28','#e2b87d',.56);
        line('M-5.95 3.4H2.05M-10.19 13.57H10.06',ink,.95);
        line('M-6.61 18.16L-5.87 15.35',ivory,.91);
        line('M-4.5 18.24L-4.1 15.44','#b17634',.93);
        for(const sign of [-1,1]) at([sign*5.86,18],.06*sign,()=>{
            path('M-3.84 0H3.92V8.34L.17 9.25L-3.84 8.5Z','#584337',ink,.65);
            line('M-3.19 1.22H3.29M-3.19 2V7.62L.36 8.27L3.29 7.67V2.09',rim,.49);
        });
    });
}

function jacket(box,a,p) {
    const {ctx,at,path,line,dot,cloth}=box;
    const color='#'+a.jacket;
    const long=!!a.skirt;
    if(p.rear) {
        if(long) path('M-10.76 18L-14.74 35Q-5.57 36.06 0 34.54Q6.3 36.32 14.76 35L10.38 18',cloth(12,color));
        if(a.slug==='dandelox') line('M0 20L-10 31L-7 26L-10 26M0 20L10 31L7 26H10M0 23L-3 29L0 32L3 29Z','#d7a38255',.72);
        line('M0 4V26',seam,.67);
        return;
    }
    for(const sign of [-1,1]) at([0,0],0,()=>{
        ctx.scale(sign,1);
        ctx.transform(1,0,-.066*sign*p.sway,1+.027*p.hem,0,0);
        path(long?'M4 1Q9.14 -2 11.41 4L10.55 16L15.91 34Q8.75 37.51 5.1 34.21L4.73 17Z'
            :'M4.86 1.1Q9.5 -.2 11 4L10.68 16L11.84 24L6.48 29.02L4.08 14Z',cloth(10,color),seam,.83);
        path('M4.18 .1L8.41 1.41L7.84 5.32L10.61 7.08L4.8 18.05L5.32 10.32Z',color,seam,.83);
        line('M5.12 15.81L9.71 7.5M6.92 20.84L10.25 19.39',rim,.69);
        if(a.slug==='dandelox') {
            for(let y=9;y<32;y+=6) at([8.18,y],.16,()=>{
                line('M.13 -2.27Q3.6 -.24 0 2.63Q-3.35 .12 .13 -2.27M0 0L1.19 1.11','#c194764f',.62);
                dot(.08,.14,.44,'#dfaf775f');
            });
        }
    });
}

export function paintBag(box,a,p) {
    const {ctx,at,path,line,dot,cloth}=box;
    const side=p.mirror?-1:1;
    const row=p.arms.find(arm=>leftWrist(p,arm));
    const [x,y]=row[2];
    const weight=p.frontal?(p.rear?-1:1):p.rear?-.5:.48;
    const target=[p.hip[0]+(p.frontal?12*side*weight:-8.5),p.hip[1]+1.6];
    const pivot=mix(target,row[4],p.standing?.42:.16);
    const spring=p.swing??0;
    pivot[0]+=spring*2.7;
    pivot[1]=Math.min(pivot[1],Math.max(...p.legs.map(row=>row[4][1]))-8);
    const chain=new Path2D();
    chain.moveTo(x,y-4);
    chain.quadraticCurveTo(x+2*side,(y+pivot[1])*.5,pivot[0],pivot[1]);
    line(chain,ink,1.59);
    line(chain,gold,.91);
    ctx.save();
    ctx.setLineDash([.68,1.21]);
    line(chain,ivory,.72);
    ctx.restore();
    at(pivot,spring*.14,()=>{
        path('M-4.7 .34L4.41 .02L5 9.35H-5.22Z',cloth(5,a.coat),ink,1.09);
        line('M-4.23 1.02L-4.43 8.72H4.32L3.92 1.06ZM-4.14 1.34Q.35 6.7 4.01 1.34',gold,.61);
        line('M-3.4 6.83L-.8 8.04M.37 7.55L2.98 6.63',rim,.6);
        dot(.05,4.44,1.21,ink,gold);
        dot(-.19,4.21,.36+.33*p.shine,ivory);
    });
}

export function paintTorso(box,a,p) {
    const {ctx,at,path,line,wash,mask,cloth}=box;
    const {collar,axis,angle}=p;
    const batwing=a.hood||a.slug==='zohre'||a.slug==='mobina'||a.slug==='kiana';
    const reverse=p.rear?-1:1;
    const side=p.view==='e';
    const width=a.width*(p.frontal?1.05:side?.91:1)*(p.runner?1.1:1)*(batwing?1.07:1);
    at(collar,angle,()=>{
        ctx.scale(width*(1+p.lift*.035),axis/26);
        const body=path(box.cut.panel,cloth(12,a.coat,p.mirror));
        mask(body,()=>{
            if(a.rib && a.slug!=='rez' && a.slug!=='mori' && a.slug!=='kiana') stitch(box,false);
            if(a.slug==='kiana'||a.slug==='rez'||a.slug==='mori'||a.slug==='sadro') {
                wash('M-11 16Q-4 19 6 10L-1 17L5 15L-2 20L-9 17.4L-6 18Z M7.62 8.6L10.81 4L9.71 13L4 16Z','#160e224e');
                line('M-5.6 19.1Q.1 22 6.1 17.8M1.14 13.3L3.1 11.56','#d9c4ee36',.77);
            } else if(a.slug==='matin'||a.slug==='mojtaba') {
                line('M-8.51 4.32Q-.51 8.19 5.69 2.5M-6.1 19L-2.08 20.38','#d4b79e47',.52);
                wash('M-8 17L5 10L-3 17L-1 17L-7 19ZM1.91 19.4L10 12L7.1 17Z','#0f0d203a');
            }
            wash('M-10.9 1L-6.4 2.3L-2.6 3.6L6.7 2.3L10.6 1Q7.79 5.3 -.64 5.44Q-8.37 4.2 -10.9 1Z','#1f10202f');
            wash('M-12 0L-6.26 13.2L-10 9.85L-8.48 18.48L-12 16.23ZM12 6Q10 14 3 19L10.85 16L10 19L13 18Z M-11 21Q-5 25 6 20L-.5 24.27L7.06 22.74L1.76 25.22L-3.12 26.43L-11.95 23.27Z','#0c081552');
            line('M-10.91 4Q-9.23 .83 -6.48 .79M-9.58 19.25L-4.68 21.2M1.61 23.48L6.36 21.38',rim,.59);
            line('M10.45 6.43Q10.02 15.21 7.95 15.78',a.wings==='ember'?'#ffb034c7':'#c5c6fd52',.57);
            if(a.rib||a.hood) at([0,(p.fabric??0)*.53],0,()=>{
                path('M-12 23.2Q.48 25.65 12 23.2L12 27.1Q-.55 30.31 -12 27.1Z',cloth(11,a.coat),seam,.79);
                ctx.beginPath();
                ctx.rect(-12,23.94,24,7);
                ctx.clip();
                stitch(box,false);
            });
        });
        hemDetails(box,a,p);
        if(a.belt) {
            path('M-11 23.88Q0 25.35 11.05 23.9L11.06 27.02Q0 28.95 -11.13 27.02Z',ink);
            line('M-6 24.5V27.33M6.16 24.4V27.19','#655452',1.32);
        }
        const shift=p.frontal?0:side?6:3.34*reverse;
        if(!a.skirt&&!a.apron&&!a.hood&&!p.rear&&p.frontal) {
            line('M-11.35 27.1L-6.89 29.53M11.35 27.1L6.89 29.53',ink,1.14);
            line('M-11.32 27.94L-7.03 30.15M11.32 27.94L7.03 30.15',rim,.55);
        }
        const squeeze=p.frontal?1:side?.47:.82;
        if(!a.skirt&&!a.shorts&&!a.apron&&!p.rear && !side && !a.chest) {
            at([shift,26.82],0,()=>{
                line('M-.89 -.05L-.74 5.03L.12 6.68L1.52 5.04L1.26 0',seam,.61);
                line('M-2.2 1.2L-3.25 5.8M2.42 1.21L3 4.59','#fceacc35',.46);
            });
        }
        if(a.jacket) jacket(box,a,p);
        at([shift,0],0,()=>{
            ctx.scale(squeeze,1);
            if(a.belt&&!p.rear) {
                path('M-2.4 24.46H2.44V27.78H-2.41Z',ink,'#ddcbbd',.84);
                line('M2.18 26.12H.54M-2.23 24.72H.23',ivory,.58);
            }
            trim(box,a,p);
            if(a.apron) apron(box,p);
            crest(box,a,p);
        });
    });
}
