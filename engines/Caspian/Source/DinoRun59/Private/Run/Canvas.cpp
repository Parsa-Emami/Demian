#include "Stage.h"
#include <algorithm>
#include <cmath>
#include <cstdio>
#include <string_view>

namespace caspian {
namespace {
constexpr unsigned Ink=0x130f23, Gold=0xffc258, Rose=0xfa5771, Cream=0xfff0bc;
constexpr Box Items[]={
    {48,71,246,227},{367,31,208,280},{637,86,277,208},{984,49,212,256},
    {26,324,278,291},{340,349,255,255},{662,350,230,265},{973,329,249,286},
    {10,670,303,220},{318,655,307,218},{625,704,314,153},{950,702,294,149},
    {23,931,288,296},{365,942,222,270},{634,939,280,275},{957,945,265,261}
};
struct Painter {
    Stage& stage;
    const Simulation& game;
    const Body& body;
    double w,h,mid,floor,t,alpha,distance,player;
    bool mobile,menu;
    void image(int sheet,Box part,double x,double y,double width,double height,double a=1,unsigned color=0xffffff) {
        if (x>w || y>h || x+width<0 || y+height<0 || width<=0 || height<=0 || a<=0) return;
        stage.list.push_back({sheet,float(x),float(y),float(width),float(height),float(part.x),float(part.y),
            float(part.w),float(part.h),float(std::min(1.0,a)),color});
    }
    void rect(double x,double y,double width,double height,unsigned color,double a=1) {
        image(-1,{},x,y,width,height,a,color);
    }
    void kit(Box part,double x,double y,double width,double height,double a=1) {
        image(4,part,x,y,width,height,a);
    }
    void glow(double x,double y,double r,double a) {
        kit({456,483,254,254},x-r,y-r,r*2,r*2,a);
    }
    void shade(double x,double y,double width,double a=1) {
        kit({321,481,128,128},x-width/2,y-width*.082,width,width*.164,a);
    }
    void star(double x,double y,double size,double a=1) {
        kit({1286,481,116,142},x-size*.41,y-size*.5,size*.82,size,a);
    }
    void label(std::string_view text,double x,double y,double size,int tint=0,double space=.61) {
        double advance=size*space;
        x-=advance*(double(text.size())-1)*.5;
        for (char c : text) {
            int n=int(c)-32;
            if (n>0 && n<64) kit({double(n%32*64),double(tint*160+n/32*80),64,80},x-.4*size,y-.5*size,size*.8,size);
            x+=advance;
        }
    }
    void plate(double x,double y,double width,double height,unsigned fill,unsigned stroke,double opacity=.94) {
        auto bodyRect=[&](double inset,unsigned color) {
            double left=x-width/2+inset,top=y-height/2+inset;
            rect(left+4,top,width-2*inset-8,height-2*inset,color,opacity);
            rect(left,top+4,4,height-2*inset-8,color,opacity);
            rect(left+width-2*inset-4,top+4,4,height-2*inset-8,color,opacity);
        };
        bodyRect(0,stroke); bodyRect(1.6,fill);
    }
    void background() {
        double tileHeight=floor/.86, tileWidth=tileHeight*1939/811;
        double scroll=stage.reduced ? 0 : distance*.217;
        double start=-std::fmod(scroll+tileWidth*.578-mid+tileWidth*std::ceil(w/tileWidth),tileWidth);
        for (double x=start;x<w;x+=tileWidth) {
            image(0,{0,0,1939,811},x,0,tileWidth+.2,tileHeight);
            if (!stage.reduced) {
                for (double lamp : {.077,.22,.41,.682,.967})
                    glow(x+lamp*tileWidth,tileHeight*.256,42, .34+.05*std::sin(t*3));
            }
        }
        double night=.5-.5*std::cos(t*6.28318530718/90);
        rect(0,0,w,floor,0x111332,.12+night*.43);
        for(int i=0;i<16;++i) {
            rect(0,i*3,w,3,Ink,(16-i)*.036);
            rect(0,floor-130+i*8.125,w,8.2,Ink,(i+1)*.019);
        }
        if (!stage.reduced) {
            for(int i=0;i<38;++i) {
                double x=std::fmod(541*i+distance*.09+t*8,w);
                double y=std::fmod(263*i+45,floor)+6*std::sin(1.7*t+i);
                star(w-x,y,2+i%4,.43+.28*std::sin(t*3+i));
            }
        }
        rect(0,floor,w,h-floor,Ink);
        for(double x=-std::fmod(distance,192.);x<w;x+=192)
            kit({0,800,768,192},x,floor,192.3,48);
        rect(0,floor+44,w,h-floor-44,0x120f22);
    }
    void gap(double left,double width,bool deep) {
        if (width<=0 || left>=w || left+width<0) return;
        rect(left,floor,width,h-floor,0x070b18);
        for(double x : {left-2,left+width-1}) {
            rect(x,floor,3,34,Rose); rect(x,floor,3,11,Cream);
        }
        for(int i=0;i<(deep?2:1);++i)
            kit({968,488,129,130},left+6+18*i,floor+7,17,17);
    }
    void platform(double left,double y,double width) {
        kit({0,800,380,102},left,y,width,12);
        rect(left,y,width,2,0x71ffe4);
    }
    void token(double left,double altitude,bool premium) {
        double x=left+6,y=floor-altitude-8;
        if(x< -18 || x>w+18) return;
        double radius=premium?10:7.8;
        double turn=stage.reduced?1:.86+.14*std::sin(t*7+left-player+distance);
        glow(x,y,radius*2,.72);
        image(3,Items[14],x-radius*turn,y-radius,radius*2*turn,radius*2);
        if(premium) star(x+6,y-9,11);
    }
    void track() {
        for (const auto& e : game.course) {
            gap(player+e.gap.x-distance,e.gap.w,e.kind==Pattern::DoubleGap);
            if (e.platform.w) {
                double y=floor-e.platformY(game.tick-1)*(1-alpha)-e.platformY(game.tick)*alpha;
                platform(player+e.platform.x-distance,y,e.platform.w);
            }
            for(const auto& hazard : e.hazards) {
                Box a=hazard.pose(game.tick-1),b=hazard.pose(game.tick);
                obstacle(hazard.type,{player+a.x+(b.x-a.x)*alpha-distance,a.y+(b.y-a.y)*alpha,a.w,a.h});
            }
            for(const auto& gem : e.gems)
                if(!gem.collected) token(player+gem.rect.x-distance,gem.rect.y,gem.points==50);
        }
    }
    void obstacle(Prop kind, Box a) {
        double x=a.x,y=floor-a.y-a.h;
        if(x+a.w< -10 || x>w+10) return;
        shade(x+a.w/2,floor,a.w*1.35);
        if(kind==Prop::Stride) {
            for(double dx : {0.,a.w-4}) {
                rect(x+dx,y,4,a.h,0x144042);
                rect(x+dx+1,y,2,a.h,0x54fcd3);
            }
            plate(x+a.w/2,y+5,a.w+6,18,0x104746,0x79ffcb);
            label("RUN",x+a.w/2,y+4,13);
            return;
        }
        if(kind==Prop::Stack || kind==Prop::Shutter) {
            for(int i=0;i<3;++i) image(3,Items[kind==Prop::Stack?0:15],x,y+i*a.h/3,a.w,a.h/3);
        } else {
            int part=int(kind);
            if (kind==Prop::Drop) part=13;
            if (kind==Prop::Swing) part=9;
            if (kind==Prop::Pounce || kind==Prop::Charge) part=15;
            if (kind==Prop::Awning) {
                image(3,{24,932,287,90},x,y,a.w,a.h);
                return;
            }
            if (a.y>0 && kind!=Prop::Pounce && kind!=Prop::Drop) {
                for(double p : {.24,.76}) rect(x+a.w*p,y-60,1.3,64,Gold,.65);
            }
            image(3,Items[part],x,y,a.w,a.h);
        }
        bool low=kind==Prop::Pounce || kind==Prop::Shutter || (int(kind)>=8 && int(kind)<=11) || kind==Prop::Swing;
        const double center=x+a.w/2;
        if (low || kind==Prop::Charge || kind==Prop::Stack) {
            double cy=low ? y+a.h-12:y-11;
            plate(center,cy,20,19,low?0x9a2544:0x125865,Gold);
            kit({low?1110.:968.,488,129,130},center-8,cy-8,16,16);
        }
    }
    void actors() {
        const double height=game.previousY+(body.y-game.previousY)*alpha;
        double base=floor-height;
        double dimension=menu?std::min(h*.445,w*.51):58/.7;
        double ground=floor;
        bool shadow=true;
        for(const auto& e : game.course) {
            if(e.gap.w && distance>=e.gap.x && distance<e.gap.x+e.gap.w) shadow=false;
            if(body.surface==e.anchor) { ground-=e.platformY(game.tick);shadow=true; }
        }
        runner(height,base,ground,dimension,shadow,stage.frame(),stage.hero+1);
    }
    void runner(double height,double base,double ground,double dimension,bool shadow,int frame,int sheet) {
        if (shadow) shade(player,ground,dimension*(.83-.25*std::clamp(height/120.,0.,1.)),.93);
        glow(player,base-dimension*.34,dimension*.64,.6);
        if (!stage.hero && height>=0) {
            double size=dimension*.245,x=player-dimension*.45;
            double f=std::fmod(t*2.45,1.);
            bool moving=game.status==Status::Running && !stage.reduced;
            int index=!moving?0:f<.17?1:f<.35?2:f<.71?3:4;
            double u=std::clamp((f-.17)/.64,0.,1.);
            double lift=moving ? size*1.36*u*(1-u):0;
            if (shadow) shade(x,ground,size*.92,.66);
            kit({double(index*64),480,64,64},x-size/2,base-size*.97-lift,size,size);
        }
        if (!stage.reduced && game.status==Status::Running && body.surface>=0) {
            for(int i=0;i<6;++i) {
                double f=std::fmod(t*2.6+i*.166,1.);
                star(player-9-f*45,base-2-std::sin(f*3.14)*(4+i),body.slide?8:4,1-f);
            }
        }
        if(frame<0) return;
        image(sheet,{double(frame%Columns*192),double(frame/Columns*192),192,192},
            player-dimension/2,base-.94*dimension,dimension,dimension);
    }
    void controls(bool waiting) {
        double y=(floor+h)*.5+5,button=std::min(w*.39,184.);
        double side=std::min(w*.33,button*.5+74);
        if(waiting) {
            plate(mid,y,button,44,Gold,Cream);
            label(menu?"START":"RETRY",mid,y-1,24,2);
            for (int i : {-1,1}) {
                plate(mid+i*side,y,46,41,Ink,Gold);
                label(i==1?">":"<",mid+i*side,y-1,29,1);
            }
            if(h-floor>96) label(mobile?"TAP ARROWS TO SWITCH":"1 / 2   SWITCH     SPACE   PLAY",mid,y+36,12,0,.53);
        } else {
            for(int i : {0,1}) {
                double x=i?w-72:72;
                plate(x,y,110,40,Ink,i?Gold:Rose);
                kit({i?968.:1110.,488,129,130},x-44,y-10,20,20);
                label(i?"JUMP":"SLIDE",x+10,y-1,17,0,.56);
            }
            label(stage.hero?"HANNANEH":"HELIA",mid,y-2,mobile?14:18,1);
            if(h-floor>108) label("TAP TWICE TO DOUBLE JUMP",mid,y+38,12,0,.55);
        }
    }
    void interface() {
        plate(32,27,42,30,Ink,Gold);
        label(stage.reduced?"FX-":"FX+",32,26,13,1);
        if (menu) {
            double width=std::min({w*.79,h*.98,520.}),y=floor*.255;
            double top=y-width*.102;
            plate(mid,top-12,156,22,Ink,Gold);
            label("DEMIAN  /  ARCADE",mid,top-13,12,0,.57);
            kit({769,738,1278,270},mid-width/2,top,width,width*.211);
            for(int i : {-1,1}) star(mid+i*width*.535,y+(i>0?1:-1)*10,20);
            plate(mid,groundLabel(),146,26,Ink,Gold);
            label(stage.hero?"HANNANEH":"HELIA",mid,groundLabel()-1,17,0,.64);
            controls(true);
            return;
        }
        char digits[48];
        std::snprintf(digits,sizeof digits,"%06d",game.score);
        plate(mid,28,150,38,Ink,Gold);
        label(digits,mid,27,29,1,.56);
        plate(w-32,27,42,30,Ink,Gold);
        label(stage.paused?">":"II",w-32,26,17);
        std::snprintf(digits,sizeof digits,"WAVE %02d   X%d",pressure(game.tick).wave,game.combo);
        plate(mid,55,120,21,Ink,0x886049);
        label(digits,mid,54,13);
        if (stage.paused || game.status>Status::Running) {
            rect(0,0,w,h,Ink,.43);
            plate(mid,h*.41,298,114,Ink,Gold);
            label(stage.paused?"PAUSED":game.status==Status::Complete?"FINISH":"RUN OVER",mid,h*.41-22,35,1);
            std::snprintf(digits,sizeof digits,"BEST %06d",stage.best);
            label(stage.paused?"TAP TO RESUME":digits,mid,h*.41+19,19);
            if(stage.paused) label("BACK TO MENU",mid,(floor+h)/2,19);
            else controls(true);
        } else controls(false);
    }
    double groundLabel() const { return floor-std::min(h*.445,w*.51)*.728-23; }
};
}

void Stage::project(const View& view, const Mark* marks, int count) {
    list.clear();
    if (list.capacity()<256) list.reserve(256);
    Painter p{*this,game,game.body,view.width,view.height,view.width*.5,view.floor,clock,1,
        game.distance,Foot,view.width<view.height,false};
    p.background();
    for(int i=0;i<count;++i) {
        const auto& m=marks[i];
        if(m.kind==Mark::Pit) p.gap(m.x,m.w,m.value!=0);
        else if(m.kind==Mark::Lift) p.platform(m.x,view.floor-m.y,m.w);
        else if(m.kind==Mark::Bean) p.token(m.x,m.y,m.value==50);
        else if(m.kind>=0 && m.kind<=int(Prop::Awning)) p.obstacle(Prop(int(m.kind)),{m.x,m.y,m.w,m.h});
    }
    p.runner(game.body.y,view.floor-game.body.y,view.floor-view.surface,view.size,view.shadow,view.frame,1);
}

void Stage::render(int width,int height) {
    list.clear();
    if (width<=0 || height<=0) return;
    if (list.capacity()<256) list.reserve(256);
    double scale=std::min(width/420.,height/430.);
    double w=width/scale,h=height/scale;
    bool phone=w<h;
    startHalfWidth=std::min(.2,97.0/w);
    bool ready=game.status==Status::Ready;
    double alpha=game.status==Status::Running ? std::min(1.,lag/Dt):1;
    double prev=distanceAt(std::max(0,game.tick-1));
    Painter p{*this,game,game.body,w,h,w*.5,h*(phone?.715:.756),clock+lag,alpha,
        prev+(game.distance-prev)*alpha,ready?w*.5:Foot,phone,ready};
    p.background();
    p.track();
    p.actors();
    p.interface();
    for(auto& d : list) {
        d.x*=float(scale);d.y*=float(scale);d.w*=float(scale);d.h*=float(scale);
    }
}
}
