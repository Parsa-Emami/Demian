#include "Stage.h"
#include <cassert>
#include <cmath>

using namespace caspian;

static void inspect(Stage& stage,int width,int height) {
    constexpr int sizes[][2]={{1939,811},{2688,2496},{2688,2496},{1254,1254},{2048,1024}};
    stage.render(width,height);
    int actors=0;
    for (const auto& d : stage.list) {
        assert(d.sheet>=-1 && d.sheet<=4);
        assert(std::isfinite(d.x+d.y+d.w+d.h) && d.w>0 && d.h>0 && d.opacity>0 && d.opacity<=1);
        if (d.sheet<0) continue;
        assert(d.u>=0 && d.v>=0 && d.du>0 && d.dv>0);
        assert(d.u+d.du<=sizes[d.sheet][0] && d.v+d.dv<=sizes[d.sheet][1]);
        if (d.sheet==1 || d.sheet==2) {
            assert(d.sheet==stage.hero+1);
            ++actors;
        }
    }
    assert(actors==1);
}

int main() {
    Stage s;
    s.update(5);
    assert(!s.game.tick);
    s.press(Action::Switch,true);
    assert(s.hero==1);
    inspect(s,390,844);
    assert(s.hit(.18,.86)==Action::Switch);
    assert(s.hit(.5,.86)==Action::Leap);
    inspect(s,2560,1080);
    assert(s.hit(.34,.86)==Action::Switch);
    assert(s.hit(.45,.86)==Action::Leap);
    s.press(Action::Motion,true);
    assert(s.reduced);
    s.press(Action::Leap,true);
    s.update(Dt);
    assert(s.game.body.jumps==1);
    s.press(Action::Leap,false);
    s.press(Action::Leap,true);
    s.update(Dt);
    assert(s.game.body.jumps==2);
    s.press(Action::Slide,true);
    s.update(Dt);
    assert(s.game.body.fast || s.game.body.slide);
    s.press(Action::Pause,true);
    s.update(.2);
    assert(s.game.tick==3);
    s.press(Action::Pause,true);
    for(int i=0;i<800;++i) s.update(Dt);
    assert(s.game.status>Status::Running);
    s.press(Action::Leap,true);
    s.update(Dt);
    assert(s.game.tick==1);
    s.press(Action::Back,true);
    assert(s.game.status==Status::Ready && !s.game.tick);
    for (int hz : {30,60,120}) {
        for(int hero : {0,1}) {
            s.reset(271);
            s.hero=hero;
            s.practice=true;
            s.press(Action::Leap,true);
            for (int i=0; i<hz*900; ++i) {
                s.update(1./hz);
                if (i%10==0) inspect(s,i%20==0?1440:390,i%20==0?900:844);
            }
            assert(s.game.tick==54000 && s.game.score==697148);
            assert(s.game.status==Status::Complete);
        }
    }
}
