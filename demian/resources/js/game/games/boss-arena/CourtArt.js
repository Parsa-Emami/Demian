export function paintCourt(selected,canvas=document.createElement('canvas')) {
    if (canvas.width!==2592 || canvas.height!==324) {
        canvas.width=2592;
        canvas.height=324;
    }
    const c=canvas.getContext('2d');
    c.clearRect(0,0,2592,324);
    const ink='#0a101f', paper='#fff7d8', bronze='#ce834e';
    const palettes=[
        ['#492535','#a94828','#fa9b43','#ffe293'],
        ['#46122f','#ac1841','#f34355','#ffbf91'],
        ['#132f43','#116b7d','#4fd8cd','#c3fff2'],
        ['#222542','#455377','#8aa9bd','#ffd17a'],
        ['#142f71','#245ba0','#59bbf2','#d9fcff'],
        ['#371958','#763795','#dc78bc','#ffde91'],
        ['#151e48','#3b4677','#879aed','#fdf1bf'],
        ['#381529','#78253a','#f34b30','#ffbc46'],
        ['#122840','#08606d','#17bca0','#ffe493'],
    ];
    const pose=[
        [0,6,0,0,-1.1,0], [0,1,0,1,.18,0], [0,-1,0,-1,.08,0],
        [3,0,8,-4,.42,.07], [1,-2,-8,5,-.13,.03], [-3,3,-3,3,-.84,-.09],
        [-5,0,-5,7,-1.6,-.13], [8,4,5,7,-.12,.17], [7,6,7,-4,.55,.24],
        [-6,2,-4,5,.9,-.19], [0,-3,3,7,-1.17,0], [-5,6,2,1,.72,-.36],
    ];
    function stamp(path,fill,line=ink,w=1.6) {
        const p=new Path2D(path);
        if(fill) { c.fillStyle=fill; c.fill(p); }
        if(line) { c.lineWidth=w; c.strokeStyle=line; c.stroke(p); }
    }
    function oval(x,y,rx,ry,fill,line=ink,w=1.6,rot=0) {
        c.beginPath();
        c.ellipse(x,y,rx,ry,rot,0,Math.PI*2);
        c.fillStyle=fill;
        c.fill();
        if(line) { c.lineWidth=w; c.strokeStyle=line; c.stroke(); }
    }
    const stroke=(p,color,w=1.4)=>stamp(p,null,color,w);
    function at(x,y,angle,draw) {
        c.save();
        c.translate(x,y);
        c.rotate(angle);
        draw();
        c.restore();
    }
    const kind=selected;
    const [shade,mid,tint,shine]=palettes[kind];
    function enamel(x,y,width,height,edge,lit,base,shade) {
        const band=c.createLinearGradient(x,y,x+width,y+height);
        band.addColorStop(0,edge);
        band.addColorStop(.21,lit);
        band.addColorStop(.27,base);
        band.addColorStop(.68,base);
        band.addColorStop(.96,shade);
        band.addColorStop(1,lit);
        return band;
    }
    for (const facing of [1,-1]) for (const [frame,[x,y,stride,sway,arm,lean]] of pose.entries()) {
        const active=frame===7 || frame===8, awake=frame===10, dead=frame===11;
        const light=active || awake ? paper : shine;
        const heavy=kind===0 || kind===3;
        const far=facing<0;
        const cell=Number(far);
        c.save();
        c.translate(frame*216+108,cell*162+153);
        c.scale(facing*1.5,1.5);
        c.lineCap=c.lineJoin='round';
        const gem=(px,py,r,col=light)=>at(px,py,0,()=>{
            c.scale(r,r);
            stamp('M0 -1.45L1 0 0 1.45 -1 0Z',col,ink,.24);
            stamp('M0 -1.15L0 .55 -.65 0Z',paper,null);
        });
        function rose(px,py,r) {
            at(px,py,sway*.09,()=>{
                for(let i=0;i<6;i++) at(0,0,i*1.047,()=>oval(0,-r*.52,r*.53,r*.62,i%2?tint:mid,shade,1));
                oval(0,0,r*.47,r*.48,shade);
                stroke('M-2 0Q0 -4 2 -1L0 1',shine,.9);
            });
        }
        function foot(side) {
            const footX=side*((heavy?16:10)+stride), lift=side*stride<0?4:0;
            const start=x+side*7, knee=start+5+side*stride*.55;
            const line='M'+start+' '+(y-31)+' L'+knee+' -17 L'+footX+' '+(-lift-6);
            stroke(line,ink,heavy?13:8);
            stroke(line,side>0?mid:shade,heavy?9:5);
            at(footX,-lift-2,0,()=>{
                stamp('M-5 1L-4 -10 4 -10 6 -4Q12 -4 12 1Z',shade);
                stroke('M-3 -8L5 -8M5 -4L9 -3',shine,1.4);
            });
        }
        if (![2,4,5,7,8].includes(kind)) { foot(-1); foot(1); }
        c.translate(x,y-43);
        if(dead) c.scale(.97,.84);
        c.rotate(lean);
        if(kind===7) c.scale(.92,.90);
        const cloth=enamel(-20,-14,40,28,shine,tint,mid,shade);
        const trim=enamel(-12,-19,20,36,paper,shine,tint,mid);
        if (kind===7) {
            const wing=frame===2 || frame===4 || frame===8 ? .13 : -.05;
            at(-4,-9,wing,()=>{
                stamp('M7 8Q-15 -38 -49 -42Q-35 -28 -55 -15Q-37 -15 -42 9Q-20 1 -17 19Z',shade);
                stamp('M-3 0Q-19 -28 -42 -37L-29 -17 -44 -16 -22 -10 -36 2 -13 -3Z',mid,ink,1);
                stroke('M-47 -40Q-17 -29 -3 6M-22 -18L-36 -15M-15 -11L-30 -2',tint,2);
                stamp('M-39 -33Q-28 -27 -22 -19L-29 -18ZM-36 -14L-19 -15L-22 -12ZM-29 -2L-15 -10L-17 -6Z',tint,null);
                stroke('M-42 -36Q-25 -27 -15 -15',shine,.9);
            });
            stamp('M14 -15Q11 18 -16 24Q-47 25 -46 5L-56 15Q-52 38 -16 36Q30 32 25 -13Z',cloth);
            for(let i=0;i<5;i++) at(14-i*1.6-i*i*.38,1+i*5,-i*.17,()=>{
                stamp('M0 0L6 3L0 5L-4 3Z',tint,shade,.9);
                stroke('M1 1L4 3',shine,1);
            });
            stroke('M-48 24Q-11 45 9 14',shine,3);
            for(let i=0;i<6;i++) gem(-34+i*8,28-i*i*.54,2.1);
            stamp('M-4 -8L-16 -31 2 -25 -5 -47 18 -30 36 -26 49 -14 30 -6 44 3Q15 8 7 -10Z',shade);
            stamp('M3 -26L-12 -42 12 -31 18 -38 22 -27 37 -22 24 -20Z',trim);
            stroke('M-7 -39L10 -30L17 -33M31 -22L45 -15',shine,1.3);
            stamp('M12 -22L28 -18 15 -14Z',paper,ink,1);
            stamp('M17 -20L20 -19L19 -16Z',ink,null);
            stamp('M19 -12L27 -14L23 -9ZM29 -5L33 -1L28 -2Z',paper,null);
            stroke('M27 -10L38 -14M19 -5L31 0',shine,2.8);
            if (active) stamp('M33 -7L56 -17 52 -7 56 -2 36 -3Z',shine,tint,2);
        } else {
            if(kind===5 || kind===8) {
                at(-6,-21,sway*.06,()=>{
                    for(let i=0;i<10;i++) at(0,0,i*.6283,()=>{
                        stamp('M0 -29Q-14 -20 0 -4Q14 -20 0 -29Z',shade,shine,.85);
                        gem(0,-21,2.4,tint);
                    });
                    oval(0,0,17,17,mid,shine,1.3);
                });
            }
            if(kind===1 || kind===6) {
                at(-4,-12,-sway*.035,()=>{
                    stamp('M0 -7Q-23 -22 -53 -9Q-25 -7 -39 14Q-20 -2 -2 4ZM-6 -3Q-28 32 -51 24Q-33 43 -6 15Z',mid);
                    stroke('M-51 -9Q-30 -17 -10 -5M-46 26Q-20 31 -8 11',tint,2);
                });
            }
            if(kind===2 || kind===4 || kind===8) {
                for(const side of [-1,1]) for(let i=0;i<3;i++) {
                    at(side*(20+i*7),-2+i*12+sway*.4,side*(.4+i*.21),()=>{
                        gem(0,0,5-i,tint);
                        stroke('M0 -10L0 -16',shine,.8);
                    });
                }
            }
            if(kind===5) {
                for(let i=0;i<3;i++) at(-11,-8+i*8,(i-1)*-.54+sway*.03,()=>{
                    stroke('M0 0L-19 5 -33 -5',ink,5);
                    stroke('M0 0L-19 5 -33 -5',tint,2);
                    gem(-33,-5,3);
                });
            }
            const robe=heavy?'M-24 18Q-33 -16 -14 -19L15 -19Q33 -15 24 18Q0 32 -24 18Z'
                :kind===1?'M-10 -16L-6 1Q-16 22 -38 28L-21 30 -18 37 5 28 26 33 12 8 9 -16Z'
                :kind===6?'M-11 -16L-20 18 -6 15 0 24 15 13 14 -12Z'
                :kind===2?'M-12 -19L-26 29 -9 18 0 37 21 11 12 -17Z'
                :'M-18 -16Q-11 12 -30 27L-14 24 -12 34 0 29 14 37 13 23 27 29Q14 13 16 -16Z';
            stamp(robe,cloth);
            stamp('M-10 -12L-16 16 -2 11 4 18 10 -13Z',shade,null);
            if (heavy) {
                oval(-21,-9,11,13,shade);
                oval(-23,-10,6,8,trim);
                stroke('M-27 -12Q-27 -17 -22 -16M-28 -2Q-22 3 -17 -3',shine,1.2);
                stamp('M-14 -11L18 -11 14 17 -10 18Z',kind===0?'#eed6b1':shade);
                stroke('M-22 16Q0 26 23 16M-10 -9L14 -9',shine,2);
                stroke('M-22 12L-18 6L-14 14M-23 13L-16 15',tint,1.2);
                if (kind===0) {
                    stamp('M-11 -7L12 16L-9 16Z','#c27b4f',null);
                    stroke('M-7 12L10 12M-8 9L-8 1',paper,1);
                    oval(4,3,6,8,mid,ink,1,.5);
                    stroke('M6 -4Q8 0 3 3L2 9',shine,1.4);
                } else {
                    for(let i=0;i<3;i++) stroke('M-7 '+(i*5-4)+'h19',tint,2);
                    for(let i=0;i<4;i++) oval(-6+i*5,12,1.2,1.2,shine,ink,.6);
                }
            } else {
                if(kind===1) {
                    stamp('M-10 3Q-17 19 -33 27L-19 25L-15 33L-1 24Z',shade,null);
                    stroke('M-30 27L-19 27L-17 32L-5 26M-20 24Q-11 19 -8 13',shine,1.2);
                    rose(-11,21,4);
                } else if (kind===2) {
                    stamp('M-13 -6L-22 23L-9 12L-4 23L-4 -1Z',trim,shade,1);
                    stroke('M-17 3L-13 9L-19 17M6 17L0 29',paper,1.1);
                } else if (kind===6) {
                    stroke('M-16 14L-13 8L-10 14M-9 13L-12 11',shine,1.2);
                    stamp('M-12 -5L-17 5L-9 2Z',tint,null);
                } else {
                    stamp('M-14 -5L-13 14L-25 24L-13 22L-11 31L-2 23L-5 0Z',shade,null);
                    stroke('M-19 21L-11 18L-10 27L-4 23M6 22L12 29L13 19L21 23',shine,1);
                    if(kind===4) stamp('M-12 0L-17 17L-8 12Z',trim,ink,.8);
                    if(kind===5) stroke('M-16 2Q-13 14 -6 15M-18 10L-7 5M-20 17L-7 11',tint,1.1);
                    if(kind===8) for(const side of [-1,1]) gem(side*12,18,2.4);
                }
                stamp('M-13 -14L1 -8 13 -14 6 0 14 18 3 11 -1 24 -4 5Z',trim,shade,1);
                stroke('M-12 -8L0 1 12 -9M-9 4L-12 13',shine,1.4);
                gem(2,1,3.8);
            }
            at(5,-25,dead?.54:arm*.065,()=>{
                const metal=enamel(-16,-11,29,7,paper,shine,tint,mid);
                if(kind===2) {
                    stamp('M-16 -3L-7 -17 13 -16 18 -4 6 15 -9 8Z',metal);
                    stroke('M-13 -4L-5 -14L9 -13L2 -7L-5 -14M12 -13L15 -6',paper,1.1);
                }
                else oval(0,0,heavy?17:13,13,shade);
                if(kind===0) {
                    stamp('M-17 -4L-21 -16Q-4 -28 16 -15L15 -5Z',mid);
                    oval(-2,-15,20,4,bronze);
                    stroke('M-17 -15Q-3 -20 14 -15M-16 -6L18 -6',shine,2);
                    stroke('M-5 -19Q-12 -23 -3 -27',paper,2);
                    stroke('M-12 -11L-11 -8M-8 -11L-8 -8M11 -11L10 -8',shine,1.3);
                }
                if(kind===1) {
                    stamp('M-8 7Q-26 -17 -6 -19Q11 -27 17 -7L6 -10 1 -5 -6 -2 -6 10Z',metal);
                    stroke('M-11 -5Q-10 -16 6 -17M-7 -5Q-1 -8 0 -12',shine,1.1);
                    rose(far?10:-10,-10,7);
                }
                if(kind===3) {
                    stamp('M-19 -2Q-14 -23 3 -19Q15 -19 18 -3Z',metal);
                    stroke('M-22 -3L22 -3M-4 -20L6 -20',shine,3);
                    stroke('M-15 -6Q-10 -15 -4 -16M-9 -6L-6 -12',paper,1.3);
                }
                if(kind===4 || kind===8) {
                    stamp('M-15 -3L-20 -21 -7 -13 0 -27 7 -13 17 -23 14 -6Z',kind===4?metal:bronze);
                    stroke('M-18 -19L-7 -10 0 -23 7 -10 16 -20',shine,2);
                    stroke('M-10 -6L-4 -8M8 -8L12 -9',paper,1.1);
                    gem(2,-11,3);
                }
                if(kind===5) {
                    stamp('M-14 4Q-22 -20 0 -18Q20 -19 14 7Q5 -14 -14 4Z',metal);
                    stroke('M-12 -2L-8 -11L-4 -8M12 -4L10 -12L7 -9',shine,1);
                    gem(1,-12,4);
                }
                if(kind===6) {
                    stamp('M-11 3L-18 -21 -2 -11 12 -19 15 -5 5 12Z',far?tint:paper);
                    stroke('M-12 -13L-5 -5M11 -12L8 -6',mid,1.6);
                }
                stamp('M-8 -3L16 -4 10 7 3 9 -8 4Z',ink,null);
                if (!dead) {
                    oval(0,-.2,2.1,frame===9?.7:3.3,light,null,0,-.26);
                    oval(10,-1,1.5,frame===9?.7:2.6,light,null);
                }
                if(kind===4) stamp('M-12 3L4 7 15 3 5 25 0 16 -7 19Z',shine,shade,1);
                if(kind===8) stroke('M-7 5L3 9 11 5',shine,2);
                if(!far && kind!==6) gem(-12,5,2.2);
            });
            at(heavy?16:9,-7,arm,()=>{
                const reach=active ? 18 : frame===6 ? 15 : 12;
                stroke('M0 0Q2 9 '+reach+' 4',ink,heavy?14:10);
                stroke('M0 0Q2 9 '+reach+' 4',far?shade:tint,heavy?9:6);
                at(reach,4,active?0:.26,()=>{
                    if(kind===3) {
                        stamp('M-5 -14L13 -20 23 -9 20 11 9 19 -6 10Z',shade);
                        stroke('M-2 -11L12 -16 19 -7 16 8 9 14 -2 8Z',shine,1.7);
                        gem(9,-1,5,tint);
                    } else if(kind===0) {
                        stroke('M-7 3L15 -9',ink,6);
                        stroke('M-7 3L15 -9',shine,3);
                        oval(15,-10,7,5,bronze,ink,1,-.45);
                    } else if(kind===4 || kind===5 || kind===8) {
                        stroke('M-1 16L4 -22',ink,5);
                        stroke('M-1 16L4 -22',shine,2);
                        oval(4,-21,8,8,shade,shine,1.5);
                        gem(4,-21,4,tint);
                    } else {
                        stamp('M-6 0L9 -4 30 -3 11 2 -6 2Z',shine,ink,1.1);
                        stroke('M6 -6L6 4',tint,3);
                    }
                    oval(0,1,4,4,mid);
                });
            });
        }
        if (awake) for(let i=0;i<5;i++) gem(-40+i*20,-27-Math.sin(i*.785)*17,2.6);
        c.restore();
    }
    return canvas;
}
