#include "Combat/LanternStage.h"
#include <cassert>
#include <cmath>
#include <cstdio>
#include <iostream>
#include <limits>
#include <string_view>

using namespace caspian::lantern;
static void inspect(Stage& s,int w,int h) {
    s.draw(w,h);
    assert(!s.draws.empty() && s.draws.size()<90);
    int heroes=0;
    for(const auto& d:s.draws) {
        assert(std::isfinite(d.x+d.y+d.w+d.h) && d.w>=0 && d.h>=0);
        if(d.sheet<0) continue;
        assert(d.sheet<SheetCount && d.u>=0 && d.v>=0 && d.u+d.du<=Art[d.sheet].width && d.v+d.dv<=Art[d.sheet].height);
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
    for (int boss=0;boss<10;boss++) for (int hero=0;hero<2;hero++) for (int face:{-1,1}) {
        Stage scene;
        scene.style=boss;
        scene.hero=hero;
        scene.press(Confirm);
        scene.game.face=face;
        inspect(scene,390,844);
        int fields=0,opponents=0;
        for (const auto& op:scene.draws) {
            if(op.sheet==(boss==1?Background:Rooms)) ++fields;
            if(op.sheet==Court || op.sheet==West || op.sheet==East) {
                ++opponents;
                if (boss==1) assert(op.sheet==(face>0?East:West));
                else {
                    const int row=2*(boss-(boss>1))+(boss==7 && opponents==1 ? face>0 : face<0);
                    assert(op.sheet==Court && op.v==162*row && op.u==0);
                }
            }
        }
        assert(fields==1 && opponents==(boss==7?2:1));
        scene.press(Motion);
        scene.game.x=scene.game.enemy-24;
        scene.press(Jump);
        for (int i=0;i<8;++i) scene.update(caspian::Dt);
        scene.press(Light);
        for (int i=0;i<5;++i) scene.update(caspian::Dt);
        assert(scene.game.plunge==1 && scene.game.rebound==10 && scene.game.falls==1);
        inspect(scene,1280,720);
        scene.press(Motion);
        inspect(scene,390,844);
    }
    for (int boss=0;boss<10;boss++) {
        Stage arena;
        arena.style=boss;
        arena.difficulty=2;
        arena.press(Confirm);
        auto& t=arena.game;
        t.phase=2;
        t.turn=1;
        t.prepare();
        assert(t.pattern>=6 && t.pattern<=8);
        constexpr std::string_view warning[]{"Vault","Columns","Pincer"};
        for (int pass=0;pass<2;pass++) {
            arena.reduced=pass!=0;
            inspect(arena,pass?390:1280,pass?844:720);
            bool shown=false;
            for (const auto& label:arena.labels)
                if (std::string_view(label.text).starts_with(warning[t.pattern-6])) shown=true;
            assert(shown);
        }
        for (int i=0;i<80;i++) {
            arena.update(caspian::Dt);
            inspect(arena,390,844);
        }
        assert(t.hp==84 && !t.shots);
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
            std::cout<<t.tick<<' '<<t.x<<' '<<t.y<<' '<<t.vy<<' '<<t.clip<<' '<<t.elapsed<<' '<<t.hp<<' '<<t.stamina<<' '<<t.energy<<' '<<t.enemy<<' '<<t.life<<' '<<t.phase<<' '<<t.aim<<' '<<t.pattern<<' '<<t.warning<<' '<<t.round<<' '<<t.ally<<' '<<t.score<<' '<<t.result<<' '<<t.seed<<' '<<t.reveal<<' '<<t.impact<<' '<<t.contactX<<' '<<t.contactY<<' '<<t.courtFrame()<<' '<<t.shield<<' '<<t.breach<<' '<<t.rebound<<' '<<t.plunge<<' '<<t.frost<<' '<<t.followUp<<' '<<t.enemyY<<' '<<t.signature<<' '<<s.frame()
                <<' '<<t.active<<' '<<t.rest<<' '<<t.launchY<<' '<<t.rushHit<<' '<<t.shots<<' '<<t.bolt<<' '<<t.second<<'\n';
        }
    }
}
