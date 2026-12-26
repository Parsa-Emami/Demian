#include "LanternStage.h"
#include <algorithm>
#include <cmath>

namespace caspian::lantern {
#include "Grips.inl"
static_assert(sizeof(Grips)/sizeof(Grips[0])==2*SideFrames);
constexpr const char* Titles[]{"Lantern Hall","Boss Rush","Shadow Descent","Echo Expedition","Perfect Blade","Nightmare Arena",
    "Crimson Duel","Titan Hunt","Shadow Trials","Last Stand","Dead Cafe","Bullet Abyss","Soul Trials","Phantom Tower","Colosseum"};
constexpr const char* Styles[]{"Barista","Guardian","Duchess","Phantom","Waiter","Frost","Weaver","Twins","Dragon","Echo"};
constexpr const char* Levels[]{"Story","Standard","Expert"};
constexpr const char* Hints[]{"Defeat the guardian","Clear ten fights","Reach the right gate","Three actions each turn","Parry five in a row",
    "Survive five waves","Special changes stance","Strike in recovery","Reach three gates in 30s","Survive twelve waves","Choose risk or health",
    "Avoid crossing shots","Special heals twice","Reach the upper gate","Win three duels"};
constexpr const char* Buttons[]{"Left","Right","Jump","Dash","Guard","Hit","Heavy","Skill","Hold","Burst"};
constexpr int ButtonsMask[]{Left,Right,Jump,Dodge,Guard,Light,Heavy,Special,Charge,Ultimate};
constexpr int MenuMask[]{Previous,Next,Swap,Cycle,Difficulty,Confirm};
constexpr const char* MenuText[]{"Prev","Next","Hero","Style","Level","Play"};

void Stage::clear() {
    held=edges=0;
    lag=0;
    game.pending=game.attackBuffer=game.jumpBuffer=game.charge=game.guard=0;
}

void Stage::press(int key) {
    if (key==Motion) { reduced=!reduced; return; }
    if (key==Return) { clear(); menu=true; paused=false; return; }
    if (menu) {
        if (key==Previous || key==Left) mode=(mode+14)%15;
        if (key==Next || key==Right) mode=(mode+1)%15;
        if (key==Swap || key==Heavy) hero=1-hero;
        if (key==Cycle || key==Guard) style=(style+1)%10;
        if (key==Difficulty || key==Dodge) difficulty=(difficulty+1)%3;
        if (key!=Confirm && key!=Jump && key!=Light) return;
    }
    if (menu || game.result) {
        if (!menu && key!=Confirm && key!=Jump && key!=Light) return;
        const int room=!menu && game.result<0 ? game.checkpoint : 0;
        clear();
        game=LanternTrial{};
        game.start(mode,hero,difficulty,271,style);
        if (room) { game.round=room; game.room(); }
        menu=paused=false;
        return;
    }
    if (key==Pause || key==Confirm) { clear(); paused=!paused; return; }
    if (paused || !key) return;
    if (key==Guard) edges|=Parry;
    if (key & (Left|Right|Guard|Charge)) held|=key;
    else edges|=key;
}

void Stage::release(int key) {
    if (key==Charge && (held&Charge)) edges|=Release;
    held&=~key;
}

void Stage::update(double dt) {
    if (menu || paused || !std::isfinite(dt) || dt<=0) return;
    lag+=std::min(dt,.1);
    while (lag>=Dt) {
        game.step(held|edges);
        edges=0;
        lag-=Dt;
    }
}

void Stage::benchmark(int index) {
    if (index<0) return;
    const int pass=(index/600)%30;
    const int age=index%600;
    if (age==0 || game.result || menu) {
        press(Return);
        hero=pass/15;
        mode=pass%15;
        style=pass%10;
        difficulty=0;
        press(Confirm);
    }
    release(Left);
    release(Right);
    press(game.x<game.enemy ? Right : Left);
    if (age%99==32) press(Jump);
    if (age%36==0) press(Light);
    if (age%211==0) press(Dodge);
    update(Dt);
}

int Stage::hit(float x,float y) const {
    if (x<0 || x>=1 || y<0 || y>=1) return 0;
    if (y<.16f) return x<.25f ? Return : x>.75f ? Pause : Motion;
    if (game.result && !menu) return Confirm;
    if (y<.74f) return 0;
    if (menu) return MenuMask[std::min(5,int(x*6))];
    return ButtonsMask[std::min(4,int(x*5))+(y<.87f?0:5)];
}

int Stage::frame() const {
    const auto& strip=Clips[game.clip];
    int age=game.elapsed;
    if (strip.loop) age%=strip.end[strip.count-1];
    int f=0;
    while (f+1<strip.count && age>=strip.end[f]) ++f;
    return strip.offset+f+(game.facing<0?SideFrames:0);
}

void Stage::draw(int width,int height) {
    draws.clear();
    labels.clear();
    if (width<=0 || height<=0) return;
    const float w=float(width), h=float(height);
    const float ui=std::min(w/470.f,h/360.f);
    const auto rect=[&](float x,float y,float a,float b,unsigned color,float alpha=1.f) {
        draws.push_back({-1,x,y,a,b,0,0,0,0,alpha,color});
    };
    const auto sprite=[&](int sheet,float x,float y,float a,float b,float u,float v,float du,float dv,float alpha=1.f) {
        draws.push_back({sheet,x,y,a,b,u,v,du,dv,alpha,0xffffff});
    };
    const auto label=[&](const char* text,float x,float y,float size=1.f) {
        labels.push_back({text,x*w,y*h,ui*size});
    };
    auto& t=game;
    const int heroId=menu?hero:t.hero^t.ally;
    const float span=reduced || w>=h ? 800.f : std::clamp(float(t.abs(t.x-t.enemy)+180),410.f,800.f);
    const float s=std::min(w/span,h/(mode==Trial::Tower ? 620.f:480.f));
    const float edge=std::max(0.f,400.f-w/(2*s));
    const float center=400+std::clamp((t.life?(t.x+t.enemy)*.5f:float(t.x))-400,-edge,edge);
    const float base=h*.68f;
    const float ox=w*.5f-center*s;
    const float bg=std::max(w*1.14f,h*1.55f);
    sprite(Background,(w-bg)*.5f+(reduced?0:400-center)*s*.12f,base-bg*.5f,bg,bg*2/3,0,0,1152,768);
    constexpr unsigned zones[]{0x103349,0x482039,0x212854};
    rect(0,0,w,h,zones[(t.round/3)%3],.36f);
    rect(0,base,w,h-base,0x06101c,.92f);
    rect(0,base,w,2*s,0xf5cd84);
    label(menu?"Dino Run":"Menu",.03f,.035f);
    label(reduced?"Still":"Motion",.44f,.035f);
    if (menu) {
        rect(0,h*.15f,w,h*.56f,0x060f1d,.78f);
        label(Titles[mode],.10f,.23f,1.45f);
        label(Hints[mode],.10f,.35f,1.f);
        label(hero?"Hannaneh":"Helia",.10f,.48f);
        label(Levels[difficulty],.10f,.57f);
        if (!mode) label(Styles[style],.36f,.57f);
        const float a=ui*196;
        sprite(Helia+hero,w*.76f-a*.5f,h*.43f-a*.5f,a,a,0,0,Tile,Tile);
        for (int i=0;i<6;i++) {
            rect(w*i/6+2,h*.74f,w/6-4,h*.24f,i==5?0x286362:0x192837);
            label(MenuText[i],(i+.16f)/6,.83f);
        }
        return;
    }
    label(paused?"Resume":"Pause",.81f,.035f);
    const auto box=[&](float x,float y,float a,float b,unsigned color,float alpha=1.f) {
        rect(ox+x*s,base-(y+b)*s,a*s,b*s,color,alpha);
    };
    if (t.platforms()) {
        for (int i=0;i<3;i++) {
            box(t.shelf(i)-58,t.height(i)-10,116,10,0x091222);
            box(t.shelf(i)-58,t.height(i)-2,116,2,0x95f3db);
        }
        if (mode==Trial::Timed) for (int x:{295,516}) box(x-30,0,60,25,0xff8058,.72f);
        box(mode==Trial::Tower?t.shelf(2):734,mode==Trial::Tower?t.height(2):0,32,54,t.life?0x545968:0x97f8de,.72f);
    }
    if (t.warning || t.active) {
        const auto warn=[&](float x,float widthUnits,float high) {
            box(x,0,widthUnits,high,0xff875b,t.active?.83f:.34f);
            box(x,0,widthUnits*(1-float(t.warning)/t.windup),3,0xffdd9e);
            if (heroId) box(x,high,widthUnits*t.warning/t.windup,3,0xffe88d);
        };
        if (t.pattern>=4) {
            const int r=t.pattern==4 ? 58:42;
            warn(t.aim-r,2*r,42);
            if (t.pattern==5) warn(800-t.aim-r,2*r,42);
        } else {
            const int dist=t.pattern==3 ? (t.face>0 ? 800-t.enemy:t.enemy):t.span();
            warn(t.enemy-(t.face<0?dist:0),dist,t.pattern==3?31:t.pattern==1?42:70);
        }
    }
    if (t.capacity) {
        constexpr int attack[]{4,6,8,10,6,10};
        const int pose=!t.life?15:t.warning?attack[t.pattern]:t.active?attack[t.pattern]+1:t.shock?13:t.rest?12:1;
        box(t.enemy-44,-3,88,6,0x060914,.65f);
        sprite(t.face>0?East:West,ox+(t.enemy-78)*s,base-(t.enemyY+109)*s,156*s,114*s,156*(pose%4),114*(pose/4),156,114);
    }
    if (t.shots) box(t.bolt-8,10,16,16,0xffc681);
    if (t.shots==2) box(t.second-8,75,16,16,0xffc681);
    if (!heroId) {
        const int f=!t.vx || reduced ? 0 : (t.tick/6)%4+1;
        sprite(Rabbit,ox+(t.rabbit-12)*s,base-23*s,24*s,24*s,64*f,0,64,64);
    }
    const int slot=frame();
    const float k=s*60/106;
    box(t.x-20,-2,40,4,0x060914,.75f);
    sprite(Helia+heroId,ox+t.x*s-Tile*k*.5f,base-t.y*s-(Tile-16)*k,Tile*k,Tile*k,
        (slot%Cols)*Tile,(slot/Cols)*Tile,Tile,Tile,t.veil?.35f:1.f);
    if (t.impact && !reduced) {
        const float ax=t.x+Grips[slot][0]/16.f;
        const float ay=t.y-Grips[slot][1]/16.f;
        const int segments=std::clamp(int(std::hypot(t.contactX-ax,t.contactY-ay)/4),1,20);
        for (int i=0;i<=segments;++i) {
            const float u=float(i)/segments;
            box(ax+(t.contactX-ax)*u-1.5f,ay+(t.contactY-ay)*u+16*u*(1-u)-1.5f,3,3,0xffe7ae,t.impact/5.f);
        }
        box(t.contactX-3,t.contactY-3,6,6,0xffcd74,t.impact/5.f);
    }
    if (t.hover) box(t.x-17,t.y-5,34,2,0x92f2da);
    if (t.guard) box(t.x+t.facing*27,t.y+8,3,50,0x8bf3ff);
    if (t.attack && t.attackAge>=t.wind && t.attackAge<t.wind+4)
        box(t.x-(t.facing<0?t.reach:0),t.y+30,t.reach,3,0xffecbf);
    rect(w*.03f,h*.10f,w*.4f,6*ui,0x172333);
    rect(w*.03f,h*.10f,w*.004f*t.hp,6*ui,0x8de8ca);
    rect(w*.03f,h*.10f+8*ui,w*.004f*t.stamina,2*ui,0xffdb80);
    rect(w*.03f,h*.10f+12*ui,w*.004f*t.energy,2*ui,0x97bdff);
    if (t.capacity) rect(w*.57f,h*.1f,w*.4f*t.life/t.capacity,6*ui,0xffab70);
    label(Titles[mode],.57f,.145f);
    label(heroId?"Hannaneh":"Helia",.03f,.145f);
    if (t.warning) {
        constexpr const char* Alert[]{"Punch / Parry","Slam / Jump","Rush / Dash","Bolt / Jump","Steam / Move","Twins / Jump"};
        label(Alert[t.pattern],.32f,.22f);
    } else if (t.mode==Trial::Titan && t.turn && (t.rest>14 || t.counter)) label("Strike now",.32f,.22f);
    if (t.clear>=36) label("Hit: heal    Heavy: power",.23f,.24f);
    if (!reduced && !paused && !t.result && (t.reveal || (t.clear && t.clear<36))) {
        const float fade=t.clear?std::sin(t.clear*3.14159265f/36.f):std::min(1.f,t.reveal/12.f);
        rect(w*.24f,h*.28f,w*.52f,28*ui,0x0b1623,.88f*fade);
        rect(w*(.5f-.24f*fade),h*.28f+26*ui,w*.48f*fade,1.5f*ui,0xffe2a9);
        label(t.clear?"Jump to continue":Titles[mode],.34f,.295f);
    }
    if (paused || t.result) {
        rect(0,h*.32f,w,h*.22f,0x020914,.86f);
        label(paused?"Paused":t.result>0?"Cleared / Replay":"Retry",.34f,.4f,1.35f);
    }
    for (int i=0;i<10;i++) {
        const float top=.74f+.13f*(i/5);
        rect(w*(i%5)/5+2,h*top,w/5-4,h*.13f-2,0x192837,.9f);
        label(Buttons[i],(i%5+.14f)/5,top+.035f);
    }
}
}
