import { ink, seam, ivory, gold, rim } from './cloth.mjs';

export function chestPanels(box,a,p) {
    const {ctx,at,path,wash,line,dot}=box;
    if (p.rear) {
        if (a.collar && !a.jacket) {
            line('M-11 5.2Q-.4 8.6 11 5.2M0 7.7V14',seam,.82);
            line('M-9.6 6.35Q-5.8 7.12 -2 7.21',rim,.55);
        }
        return;
    }
    if(a.slug==='arsal') {
        line('M-5.94 1.43L-3.64 6.71L-.14 4.28L3.39 6.86L6.29 1.32',ink,.91);
        line('M-3.56 6.05L-.21 3.74L3.17 6.17M-10 19L-4.91 22.83M5 22L9 20','#d7b58a72',.51);
        if(p.view!=='e') at([p.side*5.61,8.5],0,()=>{
            path('M-2.61 0H2.61L2.53 5.36L.04 6.58L-2.55 5.39Z','#2c2b2c',ink,.51);
            line('M-2.24 .77H2.31M-2.17 1.59V4.79L-.26 5.89','#d8c7ae66',.43);
        });
    } else if(a.slug==='ainaz') {
        wash('M-5 0L0 19L5 0Z','#483834');
        for (const sign of [-1,1]) at([0,0],.035*p.sway,()=>{
            ctx.scale(sign,1);
            path('M4.6 .8L7.56 4.8L5.76 6.46L8.03 8.35L.1 21.82Z','#f3ddb7',seam,.72);
            line('M6.55 4.55L4.85 6.2L7.11 8.43L1.33 18.83','#fff8df',.59);
            line('M5.12 19.89L9.52 18.82',ink,.87);
            line('M5.37 20.48L9.63 19.53',rim,.49);
        });
    } else if(a.slug==='yalda') {
        for(const sign of [-1,1]) at([0,0],0,()=>{
            ctx.scale(sign,1);
            path('M9.97 16.71L5.94 19.2L6.45 23.41L11.26 21.15Z','#213048',seam,.62);
            line('M6.86 19.28L9.5 17.76M2.41 8.46H6.72','#93b3cc',.55);
        });
        line('M.13 10.77V24.82','#b1c2d3',.66);
    } else if(a.slug==='marjan'||a.slug==='amirreza'||a.slug==='hossein') {
        if(p.view==='e')return;
        at([p.side*5.7,8.35],.045*p.sway,()=>{
            path('M-2.86 0H2.84L2.66 5.43L0 6.71L-2.77 5.29Z',a.coat,seam,.62);
            line('M-2.36 .77H2.25M-1.96 1.53V4.71L-.11 5.79',rim,.48);
            dot(0,1.71,.56,a.slug==='marjan'?gold:ivory,ink);
        });
    } else if(a.slug==='mobina') {
        at([.94,22.64],p.sway*.11,()=>{
            line('M-2 -.55L-2.94 8.18M1 -.58L1.55 6.82',ink,1.19);
            line('M-2.78 7.85L-2.99 8.3M1.49 6.58L1.64 7.1',ivory,.74);
        });
    } else if(a.slug==='amin'||a.slug==='iman') {
        line('M-6.49 2.98L-3.54 6.74L-.93 4.91M6.62 3L3.71 6.76L.79 4.81',a.slug==='amin'?'#69dbc4':'#c53c46',.78);
    }
}

export function hemDetails(box,a,p) {
    const {ctx,at,path,wash,line,cloth}=box;
    if(a.belt||a.apron||a.jacket||a.shorts)return;
    const loose=a.hood||a.plaid||/^(mojtaba|darya|matin|kiana|mobina|sadro|marjan|setayesh|zohre)$/.test(a.slug);
    at([0,22.5],p.sway*.054,()=>{
        ctx.transform(1,0,-.21*p.sway,1+.085*p.hem,0,0);
        if(loose) {
            const shirt=a.slug==='marjan';
            path(shirt?'M-11.42 -2.72Q-13.6 2.3 -9.27 6.63L-2.3 8.57L0 3.7L2.55 8.65L10.51 6.35Q13.71 3.01 11.4 -2.38'
                :'M-11.4 -2.56Q-14.15 2.1 -10.92 5.44Q-1.08 10.95 11.65 5.11Q14.32 3.02 11.7 -2.4',cloth(12,a.coat),ink,.84);
            wash('M-11.93 .18Q-1 6.16 9 -1.02L1.26 3.43Q6.88 3.38 12 1.06Q4.73 7.81 -3.1 5.08L-11.04 1.92L-3.18 3.45Z','#140c185e');
            line('M-10.88 4.52Q-4.32 7.19 1.64 6.85M3.55 6.42L8.18 5.16',rim,.48);
            if(a.hood||a.rib||a.slug==='sadro') {
                line('M-10.32 3.6Q-1.37 7.8 10.11 4.09',ink,.75);
                line('M-8.8 4.4v1.1M-6.4 5.2v1.22M-4 5.67v1.35M-1.61 5.91v1.36M.83 5.91v1.38M3.2 5.79v1.34M5.56 5.59v1.23M8.2 5.18v1.13',seam,.7);
            }
        } else {
            wash('M-10 .7Q1 3.96 9.21 -.5L2 2.62L6.75 2.61Q-5.11 5.31 -10 .7Z','#1811234d');
            line('M-9.42 2.41Q-2.6 4.02 5.43 3.51',rim,.48);
        }
    });
}

export function sleeveDetails(box,a,p) {
    const {wash,path,line,cloth,dot}=box;
    if (a.slug==='mobina') {
        path('M-5.23 -3H5.18L5.97 9.5Q0 11.85 -6 9.71Z',cloth(5,'#3c3036'),ink,.92);
        line('M-4.48 8.07Q.3 10.41 4.39 8.05',rim,.59);
    } else if (a.slug==='dandelox') {
        line('M.22 1.57C-5 6 5 7 .22 11.59C6.66 5.76 -5.86 5.64 .22 1.57ZM-3 6H2.86','#d69c755e',.73);
        dot(.22,6.2,.64,gold);
    } else if (a.slug==='amin'||a.slug==='iman') {
        line('M-5 10.19Q-.51 12.57 5 10.21',a.slug==='iman'?'#a33742':'#1f5b5e',1.33);
        line('M-4.86 9.14Q.42 11.24 4.81 9.03',rim,.61);
    } else if (a.jacket||a.collar==='shirt') {
        line('M-4.3 4.04Q-2.18 6.57 .51 5.08M-3.92 6.23L-1.83 7.28',rim,.54);
    } else {
        wash('M-4.95 2.6Q-1.3 -1.32 3.77 1.76L.42 1.69L-2.62 3.51L-1.58 2.04Z','#ffe4c630');
    }
}
