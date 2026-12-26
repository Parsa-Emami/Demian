#include "Combat/LanternStage.h"
#include <cassert>
#include <cmath>
#include <cstdio>
#include <iostream>
#include <limits>

using namespace caspian::lantern;
static void inspect(Stage& s,int w,int h) {
    s.draw(w,h);
    assert(!s.draws.empty() && s.draws.size()<90);
    constexpr int sizes[][2]={{1152,768},{Cols*Tile,Rows*Tile},{Cols*Tile,Rows*Tile},{624,456},{624,456},{320,64}};
    int heroes=0;
    for(const auto& d:s.draws) {
        assert(std::isfinite(d.x+d.y+d.w+d.h) && d.w>=0 && d.h>=0);
        if(d.sheet<0) continue;
        assert(d.sheet<SheetCount && d.u>=0 && d.v>=0 && d.u+d.du<=sizes[d.sheet][0] && d.v+d.dv<=sizes[d.sheet][1]);
        if(d.sheet==Helia || d.sheet==Hannaneh) ++heroes;
    }
    assert(heroes==1);
}
int main(int argc, char**) {
    Stage stage;
    inspect(stage,390,844);
    stage.press(Swap);
    stage.press(Confirm);
    assert(stage.game.hero==1);
    stage.press(stage.hit(.27f,.78f));
    stage.press(stage.hit(.5f,.78f));
    stage.update(caspian::Dt);
    assert(stage.game.x>176 && stage.game.y>0);
    stage.press(Pause);
    stage.update(.2);
    assert(stage.game.tick==1 && !stage.held);
    stage.press(Pause);
    stage.update(std::numeric_limits<double>::quiet_NaN());
    stage.update(2.);
    assert(stage.game.tick==7);
    stage.press(Return);
    stage.press(Next);
    assert(stage.mode==1 && stage.menu);
    for (int i=0;i<22;i++) for (int facing : {-1,1}) {
        stage.game.clip=i;
        stage.game.facing=facing;
        for (int j=0;j<180;j++) {
            stage.game.elapsed=j;
            const int index=stage.frame();
            assert(index>=0 && index<2*SideFrames && (index>=SideFrames)==(facing<0));
        }
    }
    if (argc==2) {
        Stage profile;
        for(int i=0;i<36000;++i) {
            profile.benchmark(i);
            assert(profile.hero==(i/9000)%2 && profile.mode==(i/600)%15 && !profile.menu);
            if (i%30==0) inspect(profile,1280,720);
        }
        return 0;
    }
    std::ios::sync_with_stdio(false);
    int kind,hero,level,seed,style,steps;
    while (std::cin>>kind>>hero>>level>>seed>>style>>steps) {
        Stage s;
        s.menu=false;
        s.mode=kind;
        s.game.start(kind,hero,level,seed,style);
        for (int i=0;i<steps;i++) {
            int mask;
            if (!(std::cin>>mask)) return 2;
            auto& t=s.game;
            t.step(mask);
            if (i%9==0) inspect(s,i%2?390:1366,i%2?844:768);
            std::cout<<t.tick<<' '<<t.x<<' '<<t.y<<' '<<t.vy<<' '<<t.clip<<' '<<t.elapsed<<' '<<t.hp<<' '<<t.stamina<<' '<<t.energy<<' '<<t.enemy<<' '<<t.life<<' '<<t.phase<<' '<<t.aim<<' '<<t.pattern<<' '<<t.warning<<' '<<t.round<<' '<<t.ally<<' '<<t.score<<' '<<t.result<<' '<<t.seed<<' '<<t.reveal<<' '<<t.impact<<' '<<t.contactX<<' '<<t.contactY<<' '<<s.frame()<<'\n';
        }
    }
}
