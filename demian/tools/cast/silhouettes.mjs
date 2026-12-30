const panels = {
    fitted:'M-11.8 6Q-11.7 .8 -5.2 -.7Q0 -1.8 5.2 -.7Q11 .3 11.7 5.3L10.2 13.9Q9 18.4 11.2 21.1L10.4 22.3L11.4 25.6Q.2 28.4 -11.4 25.6L-10.8 22.6L-11.8 21.7Q-9 17.7 -10.4 13.6Z',
    wool:'M-12 6Q-12 .7 -5 -.8Q0 -2.2 5 -.8Q11.5 .1 12 6L11.5 11Q13.1 15.3 11.7 18.5L12.6 19.8Q13.7 23.4 10.9 25.1Q-1 29.3 -10.9 25.5Q-13.7 23.1 -12.1 19.2L-11 17.8L-12.6 18.4Q-11.2 13.5 -12 6Z',
    shirt:'M-12.3 5Q-10.7 .6 -4.5 -.6Q0 -2 4.6 -.6Q11 .5 12.3 5L11.3 14.1L12.3 17.8L11 19.1L12.1 24Q10 27.3 .6 26.2Q-6 27.9 -12.2 24.6L-11.7 18L-12.4 16.9L-11.4 15Z',
    relaxed:'M-12 5Q-10.6 -.6 -5 -.7Q.4 -1.7 5 -.7Q11 0 12 5Q10.6 13 12.6 19.8L11.1 19.3L12.3 21.9L11.8 25L3.8 27.7L1.8 27L-1.8 27.6L-11.7 25.5L-12.6 21L-11.1 17L-12.2 17.2Q-10.3 9.9 -12 5Z',
    open:'M-11.6 6Q-11.8 .3 -4.3 -.9L0 -.3L4.6 -.9Q11 .2 11.6 6L10.1 16L11.2 25.3Q-.2 28.1 -11.2 25.1L-10.2 16Z',
};
function cut(panel, shoulder, leg, footwear, trim, folds) {
    return Object.freeze({ panel:panels[panel], shoulder, leg, footwear, trim, folds });
}

export const silhouettes = Object.freeze({
    negar:cut('open',.86,1.03,'court','#fbeabe','drape'),
    mojtaba:cut('relaxed',.89,1.01,'street','#e59a58','slack'),
    rez:cut('wool',.93,.99,'canvas','#e3c59a','canvas'),
    zohre:cut('wool',.88,.99,'loafer','#bc9c89','flare'),
    sinoo:cut('wool',.92,1.02,'street','#ed8940','drape'),
    matin:cut('relaxed',.9,1.04,'street','#d6b08a','drape'),
    pezhman:cut('shirt',.86,.98,'court','#edddc4','roll'),
    darya:cut('relaxed',.9,1.05,'court','#f5dcc0','drape'),
    arsal:cut('fitted',.91,1,'oxford','#d4a46d','press'),
    ainaz:cut('open',.86,1.04,'flat','#f4d89b','flare'),
    amin:cut('shirt',.83,1.03,'street','#877d7b','slack'),
    amirreza:cut('shirt',.88,.98,'court','#fff2d4','roll'),
    dandelox:cut('open',.89,1,'loafer','#c49571','pleat'),
    elaheh:cut('fitted',.92,1.02,'canvas','#cdaea8','roll'),
    hanna:cut('open',.86,1,'heel','#dfad6b','bias'),
    hossein:cut('fitted',.87,.96,'oxford','#beb1a5','press'),
    iman:cut('shirt',.86,1,'street','#b23b49','slack'),
    kiana:cut('wool',.93,1.04,'street','#cd959a','flare'),
    marjan:cut('shirt',.92,1.01,'court','#e4c49f','drape'),
    mobina:cut('relaxed',.89,1.11,'court','#f5e4ca','drape'),
    mohana:cut('fitted',.8,1.06,'canvas','#ecd1ae','slack'),
    mori:cut('wool',.97,1.08,'street','#d3c4ac','roll'),
    sadro:cut('wool',.91,1.04,'court','#e5d2bb','drape'),
    setayesh:cut('relaxed',.89,1.02,'street','#edcba8','slack'),
    tiam:cut('relaxed',.89,1.04,'canvas','#f9deb9','drape'),
    uzudi:cut('relaxed',.9,1,'court','#c69059','cargo'),
    yalda:cut('wool',.96,1.03,'court','#abc4d9','roll'),
});

const falls={
    press:'M-2 -1Q-.37 5 -.6 15L.21 14L.7 3L2 -.3ZM4 3L3.1 14L4.8 16Z',
    drape:'M-5 1Q-.8 3 4 -1L-1.3 4L3 2L1 4L-4 7ZM5 7L-.3 13L2 12L-4 16L2.3 15L4.8 13L1 14L5 10Z',
    slack:'M-5 -1L.1 3L-.6 1L4 4L-1 3L-3.7 6ZM-5 10Q-3 13 3 11L-.6 14L1.7 15L-5 15ZM5 4L1 10L4 9Z',
    roll:'M-4 1L-.8 2L3 1L.2 3L-4 5ZM5 5L-2 11L3 8ZM-5 10L1.5 13L2.8 11L5 12L1.8 15L-4.5 14Z',
    flare:'M-.6 -1L-3 10L-.6 6L-1.2 14Q1.4 6 .9 1ZM4 2L2 10L3.4 7L2.6 15L5.7 16Z',
    canvas:'M-5 1Q-2 4 4 2L-1.7 5L-.3 3L-4 4ZM5 3L-.7 11L3.5 9ZM-5 11L-1 13L-2 12L4 15L-5 15Z',
};

export function trouserFolds({wash,line},cut) {
    const mode=cut.folds;
    wash(falls[mode],'#100d1c65');
    if (mode==='press'||mode==='flare') {
        line('M-.9 1L-1 9M-.8 10L-1.6 14M1.7 16L3.8 14.7','#e4cbb44d',.52);
    } else {
        line('M-3.9 .9L-.1 1.59M-3.1 10.57Q-.5 11.8 1.86 11.24M2.8 9.8L.5 10.91','#fbe1c15e',.61);
    }
}
