import { ink, ivory, rim, seam } from './cloth.mjs';

function evening(box,a,front) {
    const {path,line,cloth,cut}=box;
    path('M-3.1 -3.1L3 -3L4.1 2L-3 1Z',a.skin);
    const pump=path(front?'M-4 -.7Q-.2 1.9 4 -.7L4.4 3.5Q3 6.8 .5 6.35H-1Q-4 6 -4.3 3Z'
        :'M-5 -1Q-.4 2.7 4.8 .2L11.3 4.6Q11.8 6.4 10.2 6.35H5.4C3.3 6.35 -.4 2.35 -2.4 2.8L-3.2 6.38H-4.45Z',cloth(6,a.shoes),ink,.94);
    line(front?'M-2.2 1.8Q-.7 2 1.3 1.6':'M4.7 1.2Q6.8 2.1 8.3 3.9',cut.trim,.64);
    line(front?'M-2.8 3.3L-1.2 4':'M-.4 2.4L2.6 4',rim,.57);
    return pump;
}

function leather(box,a,front,rear) {
    const {cut,path,line,wash,cloth}=box;
    const flat=cut.footwear==='flat';
    const toe=path(front?'M-4.2 -3.8H4.3Q6.4 1.7 5.4 4.4Q4.9 6.5 2.3 6.37H-2.5Q-5.1 6.5 -5.4 4Q-6.2 .5 -4.2 -3.8Z'
        :'M-5.2 -4.1H2.6Q4.6 -.8 9 .7Q12.5 1.6 11.7 5Q10.9 6.3 6.9 6.3L3.5 6.3Q1.1 5 -.7 5.2L-1.3 6.35H-5Z',cloth(7,a.shoes),ink,1);
    wash(front?'M-5.2 3.5Q-.1 5 5.3 3.6L4.3 5.8H-4Z':'M-5 3.3L-.5 3.8Q5 5 11.4 3.7L10.8 5.7L4 6L0 4.6L-1.3 5.8H-5Z',flat?'#74412d72':seam);
    line(front?'M-4.9 4.3Q0 5.2 4.86 4.3':'M-4.7 4.1L-.7 4.4M2 4.7Q6.8 5.4 11.2 4.7',rim,.62);
    if(rear) {
        line(front?'M-3.9 .9Q0 2.2 4 .8M0 .4V3.5':'M-4.9 1.3Q-3 2.3 -1.2 .4',seam,.81);
    } else {
        line(front?'M-3.34 2.6Q-1.4 1 2.4 1.9':'M5.4 1.4Q7.7 1.2 9.6 2.5',cut.trim,.76);
        if(cut.footwear==='oxford') {
            line(front?'M-2 -.9L1.8 .7M-1.9 .7L2 -.9':'M1.5 -2L.3 .6M3.1 -.8L2.1 1.4M4.3 .08L3.7 1.84',cut.trim,.52);
        } else {
            line(front?'M-4 -.3Q0 .5 3.9 -.3':'M2.4 -.9L.2 2.8',flat?'#fce7b9':rim,1);
        }
    }
    return toe;
}

function sneaker(box,a,front,rear) {
    const {cut,cloth,line,path,wash}=box;
    const street=cut.footwear==='street';
    const canvas=cut.footwear==='canvas';
    const light=a.toe||canvas?'#f4dec1':'#38303a';
    const upper=path(front?'M-4.5 -4.2H4.45L5.67 .6Q6.8 3.3 5.4 5.1Q4.9 6.4 2.3 6.38H-2.6Q-6 6.4 -5.84 2.6L-5.42 .7Z'
        :'M-5.1 -4.5L2.9 -4.3Q4.2 -1.2 7.1 -.26Q11.9 .3 11.9 3.6L11 5.9Q9.6 6.5 6 6.34L-4.5 6.35Q-6 5.2 -5.5 1.8Z',cloth(6.5,a.shoes),ink,.97);
    if (rear) {
        path(front?'M-3 -2.6H3.04L2.4 2H-2.7Z':'M-5.2 -2.5H-2L-.6 1.08L-5.27 2Z',a.shoes,seam,.63);
        line(front?'M-2.1 .7Q0 1 2.1 .7':'M-4.9 .15L-2 .2',cut.trim,.82);
    } else {
        if (!street) wash(front?'M-5 2Q0 -.6 5.2 2.1L5 3.7H-5Z':'M6.35 -.2Q11.6 .3 11.5 3.32L5.19 3.76Z',ivory);
        if (street) line(front?'M-4.2 2.84Q-.3 .3 4.13 2.6':'M4.4 2.9L6 .7Q9.2 1 10.48 2.8',rim,.85);
        line(front?'M-2.4 -.98L1.8 .52M2.4 -.98L-1.8 .52M-2 1H2':'M1.7 -1.4L.45 .56M3.41 -.68L2.12 1.23M4.95 .04L3.96 1.98',cut.trim,.77);
        if(!front) line(canvas?'M-4.73 .5Q-2.52 -.4 -.47 1.5':'M-4.6 .2L-2.4 1.9L-.13 .8',cut.trim,street?.83:1.3);
        line(front?'M-3.2 2.5Q-2 1.8 .9 2':'M7 .92Q8.43 .7 10.05 1.84','#ffffff96',.58);
    }
    path(front?'M-5.8 2.94Q-.21 4.44 5.7 2.87Q6.2 6.5 2 6.4H-2.6Q-6 6.3 -5.8 2.94Z'
        :'M-5.31 3.02Q3.4 4.06 11.78 2.98Q11.71 6.38 8.26 6.38H-4.36Q-5.75 6.21 -5.31 3Z',light,ink,.78);
    line(front?'M-4.92 4.81Q.23 6.17 4.78 4.78':'M-4.8 5.01Q3.52 5.73 10.75 4.84',seam,.53);
    line(front?'M-3.7 4.38Q-2.5 4.8 -.13 4.8':'M4.1 4.28H8.65',rim,.61);
    return upper;
}

export function shoe(box,a,p,row,far,boot) {
    const {ctx,cut,at,wash}=box;
    const [,sign,,,foot,turn]=row;
    const style=cut.footwear;
    at(foot,boot ? boot.pitch : turn/1000,()=>{
        if (p.frontal) ctx.scale(sign<0?-1:1,1);
        const outline=style==='heel' ? evening(box,a,p.frontal)
            : style==='loafer'||style==='oxford'||style==='flat' ? leather(box,a,p.frontal,p.rear)
            : sneaker(box,a,p.frontal,p.rear);
        if(far) wash(outline,'#0f10284a');
    });
}
