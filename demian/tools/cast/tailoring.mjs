import { ink, seam, ivory, gold, rim } from './cloth.mjs';

export function chestPanels(box,a,p) {
    const {ctx,at,path,wash,line,dot}=box;
    if (p.rear) {
        if(a.slug==='dandelox') {
            for (const sign of [-1,1]) at([0,0],0,()=>{
                ctx.scale(sign,1);
                line('M1 8C6 .1 11 7 7.4 9.1Q3 10 4.9 6.7Q5.7 5.9 6.9 6.5M1 10Q8 12 8.3 18Q1.8 14.3 1 10ZM2.1 20Q6 15.9 10.9 21.8L5 20L2 26', '#d7a38255',.74);
            });
            line('M0 3.1V21.53M-9.26 17.87L0 22L9.95 17.87',seam,.87);
        } else if (a.collar && !a.jacket) {
            line('M-11 5.2Q-.4 8.6 11 5.2M0 7.7V14',seam,.82);
            line('M-9.6 6.35Q-5.8 7.12 -2 7.21',rim,.55);
        }
        return;
    }
    if(a.slug==='zohre') {
        line('M-6.41 4.38L.11 12.29L6.61 4.23','#ea4565',.89);
        line('M-.23 6.89L.25 9.68',seam,.38);
        dot(0,7.68,.46,gold);
    } else if (a.slug==='negar') {
        path('M-5 6.88Q0 8 5 6.88V18L-5 18Z','#fedc52',null);
        line('M-4.69 7.48Q0 9.64 4.69 7.48M-3.78 13.09L.32 12.59','#fff8b6',.63);
        line('M-5.81 18.24Q0 19.98 5.61 18.24M-5 20.53H5',seam,.86);
    } else if(a.slug==='ainaz'||a.slug==='arsal') {
        const silk=a.slug==='ainaz';
        wash('M-5 0L0 19L5 0Z',silk?'#483834':'#29232c');
        for (const sign of [-1,1]) at([0,0],.035*p.sway,()=>{
            ctx.scale(sign,1);
            path('M4.6 .8L7.56 4.8L5.76 6.46L8.03 8.35L.1 21.82Z',silk?'#f3ddb7':'#392f38',seam,.72);
            line('M6.55 4.55L4.85 6.2L7.11 8.43L1.33 18.83',silk?'#fff8df':'#a7857066',.59);
            line('M5.12 19.89L9.52 18.82',ink,.87);
            line('M5.37 20.48L9.63 19.53',rim,.49);
        });
    } else if(a.slug==='yalda') {
        for(const sign of [-1,1]) at([0,0],0,()=>{
            ctx.scale(sign,1);
            path('M9.97 16.71L5.94 19.2L6.45 23.41L11.26 21.15Z','#213048',seam,.62);
            line('M6.86 19.28L9.5 17.76','#93b3cc',.55);
        });
        line('M.13 10.77V15.63','#b1c2d3',.72);
        dot(.15,6.45,.98,ink,'#c89f65');
    } else if(a.slug==='marjan'||a.slug==='amirreza'||a.slug==='hossein') {
        if(p.view==='e')return;
        if(a.slug==='hossein') {
            line(p.side>0?'M2.53 9.2L4.72 9.53L2.82 11.32L4.78 11.23':'M-4.78 9.2L-2.54 9.53L-4.72 11.32L-2.52 11.23','#a39fa5ae',.52);
            return;
        }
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
        line('M-6.49 2.98L-3.54 6.74L-.93 4.91M6.62 3L3.71 6.76L.79 4.81',a.slug==='amin'?'#69dbc4':'#b99b77',.78);
        if(a.slug==='amin') {
            path('M-1.51 4.99L-.79 11L1.49 10.91L1.59 4.51Z','#077364',seam,.47);
            dot(.1,7.52,.66,'#94e8d6',ink);
        }
    }
}

export function hemDetails(box,a,p) {
    const {ctx,at,path,wash,line,cloth}=box;
    if(a.belt||a.apron||a.jacket||a.shorts)return;
    const loose=a.hood||a.plaid||/^(mojtaba|darya|matin|kiana|mobina|sadro|marjan|setayesh|zohre)$/.test(a.slug);
    at([0,22.5],p.sway*.054,()=>{
        ctx.transform(1,0,-.21*p.sway,1+.085*p.hem,0,0);
        if(loose) {
            const shirt=a.slug==='marjan'&&!p.rear;
            path(shirt?'M-11.42 -2.72Q-13.6 2.3 -9.27 6.63L-2.3 8.57L0 3.7L2.55 8.65L10.51 6.35Q13.71 3.01 11.4 -2.38'
                :'M-11.4 -2.56Q-14.15 2.1 -10.92 5.44Q-1.08 10.95 11.65 5.11Q14.32 3.02 11.7 -2.4',cloth(12,a.coat),ink,.84);
            wash('M-11.93 .18Q-1 6.16 9 -1.02L1.26 3.43Q6.88 3.38 12 1.06Q4.73 7.81 -3.1 5.08L-11.04 1.92L-3.18 3.45Z','#140c185e');
            line('M-10.88 4.52Q-4.32 7.19 1.64 6.85M3.55 6.42L8.18 5.16',rim,.48);
            if(a.slug==='zohre') wash('M-11.64 2.61Q0 6.2 11 2.97L11.35 4.99Q3 10.51 -10.83 5.29Z','#8f0c31');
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
    if (a.slug==='sinoo'||a.slug==='mojtaba') {
        line('M-4.65 1.72Q-5.06 6.53 -4.11 8.92M-4.33 10.07L-.5 11.36',a.hood?'#ffa253ce':'#ffb359a5',.84);
        wash('M-4 4L-1.7 8L-3.4 6L-4.42 7.14Z','#fa80253d');
    } else if (a.slug==='mobina') {
        path('M-5.23 -3H5.18L5.97 9.5Q0 11.85 -6 9.71Z',cloth(5,'#3c3036'),ink,.92);
        line('M-4.48 8.07Q.3 10.41 4.39 8.05',rim,.59);
    } else if (a.slug==='dandelox') {
        line('M.22 1.57C-5 6 5 7 .22 11.59C6.66 5.76 -5.86 5.64 .22 1.57ZM-3 6H2.86','#d69c755e',.73);
        dot(.22,6.2,.64,gold);
    } else if (a.slug==='amin'||a.slug==='iman') {
        line('M-5 10.19Q-.51 12.57 5 10.21',a.slug==='iman'?'#a33742':'#1f5b5e',1.33);
        line('M-4.86 9.14Q.42 11.24 4.81 9.03',rim,.61);
    } else if (a.slug==='mori'||a.slug==='kiana'||a.slug==='rez') {
        wash('M-5.4 7.05Q-.54 3.42 3.59 6.67L.39 5.78L-3.31 8.18L-3.4 7.04Z','#140f2180');
        line('M-4.9 5.8Q-1.6 4.23 1.37 5.15M-3.2 11.31L1.24 9.43',a.slug==='mori'?'#acbdff7b':'#dab1ae60',.65);
    } else if (a.jacket||a.collar==='shirt') {
        line('M-4.3 4.04Q-2.18 6.57 .51 5.08M-3.92 6.23L-1.83 7.28',rim,.54);
    } else {
        wash('M-4.95 2.6Q-1.3 -1.32 3.77 1.76L.42 1.69L-2.62 3.51L-1.58 2.04Z','#ffe4c630');
    }
}
