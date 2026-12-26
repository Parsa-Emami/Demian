#include "../Source/DinoRun59/Private/RunOpeningCheck.h"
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

static void inspectCast(int hero, int width, int height) {
    Stage stage;
    stage.hero = hero;
    for (bool reduced : {false,true}) {
        stage.reduced = reduced;
        for (bool portrait : {false,true}) {
            renderCast(stage,width,height,portrait);
            assert(openingCovered(stage,width,height,portrait));
            stage.list.front().x += width * 10.f;
            assert(!openingCovered(stage,width,height,portrait));
        }
    }
    stage.reduced = false;
    renderCast(stage,width,height,false);
    const auto previous=stage.list;
    renderCast(stage,width,height,true);
    assert(previous.size()==stage.list.size());
    int portraits=0;
    for (std::size_t i=0;i<previous.size();++i) {
        const auto& op=stage.list[i];
        const auto& before=previous[i];
        if (before.sheet!=hero+1) {
            assert(op.sheet==before.sheet);
            continue;
        }
        ++portraits;
        assert(op.sheet==CoreSheets+hero);
        assert(op.du==PortraitWidth && op.dv==PortraitHeight);
        assert(std::abs(op.y+op.h*.991f-before.y-before.h*(hero?.94f:180.f/192.f))<.01f);
        assert(op.x>0 && op.y>0 && op.x+op.w<width && op.y+op.h<height);
    }
    assert(portraits==1);
    stage.press(Action::Leap,true);
    stage.update(Dt);
    stage.render(width,height);
    const auto count=stage.list.size();
    renderCast(stage,width,height,true);
    assert(stage.list.size()==count+3);
    assert(stage.list.back().sheet==CoreSheets+hero && stage.list.back().dv==334);
    int actors=0;
    for(const auto& op : stage.list) if(op.sheet==hero+1) ++actors;
    assert(actors==1);
    stage.press(Action::Pause,true);
    renderCast(stage,width,height,true);
    for(const auto& op : stage.list) assert(op.sheet<CoreSheets);
}

int main() {
    Stage slide;
    int previous=99;
    for (int i=0;i<=30;++i) {
        slide.clip=Clip::SlideEnter;
        slide.phase=i/240.;
        const int down=slide.frame();
        slide.clip=Clip::SlideExit;
        slide.phase=(30-i)/180.;
        assert(slide.frame()==down);
        assert(down<=previous && previous-down<=1);
        previous=down;
    }
    assert(previous==90);
    slide.phase=0;
    slide.hero=1;
    slide.clip=Clip::SlideEnter;
    assert(slide.frame()==78);
    slide.hero=0;
    slide.reduced=true;
    assert(slide.frame()==78);
    for (int frame=0;frame<174;++frame) {
        assert(runnerContact(frame,false)==0);
        const int phase=(frame-14)%16;
        const bool step=frame>=14 && frame<78;
        const int sole=step && phase>=11 && phase<=13 ? 176 :
            step && (phase==10 || phase==14 || (phase==9 && frame>=46)) ? 178 : 180;
        assert(std::abs((.94f-runnerContact(frame,true))*192-sole)<.001f);
    }
    for (int hero : {0,1}) {
        inspectCast(hero,390,844);
        inspectCast(hero,1440,900);
        inspectCast(hero,844,390);
        inspectCast(hero,2560,720);
    }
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
