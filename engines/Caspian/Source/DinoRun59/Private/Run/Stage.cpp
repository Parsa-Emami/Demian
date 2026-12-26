#include "Stage.h"
#include <algorithm>
#include <cmath>

namespace caspian {
void Stage::reset(std::uint32_t value) {
    seed=value;
    game=Simulation(value);
    clip=Clip::Idle;
    phase=lag=0;
    paused=false;
    cancelInput();
}

void Stage::cancelInput() { leap=down=jumpEdge=downEdge=false; }

void Stage::press(Action action,bool held) {
    if (!held) {
        if (action==Action::Leap) leap=false;
        if (action==Action::Slide) down=false;
        return;
    }
    const bool running=game.status==Status::Running;
    if (action==Action::Motion) { reduced=!reduced; return; }
    if (action==Action::Back) { reset(seed); return; }
    if (action==Action::Pause && running) {
        paused=!paused;
        cancelInput();
        return;
    }
    if (paused) return;
    if (!running && action==Action::Switch) {
        hero=1-hero;
        reset(seed);
        return;
    }
    if (action==Action::Leap && !leap) {
        if (game.status>Status::Running) {
            if (phase<.35) return;
            reset(seed);
        }
        leap=jumpEdge=true;
    }
    if (action==Action::Slide && running) down=downEdge=true;
}

Action Stage::hit(double x,double y) const {
    if (y<.16 && x<.19) return Action::Motion;
    if (game.status!=Status::Running) return y>.75 && std::abs(x-.5)>startHalfWidth ? Action::Switch:Action::Leap;
    if (paused) return y>.74?Action::Back:Action::Pause;
    if (y<.2 && x>.79) return Action::Pause;
    return x<.38 ? Action::Slide:Action::Leap;
}

void Stage::animate() {
    auto before=clip;
    auto strip=Strips[int(before)];
    bool continuing=phase<strip.count/strip.fps-1e-8;
    const auto& b=game.body;
    if (game.status==Status::Ready) clip=Clip::Idle;
    else if (game.status==Status::Complete) clip=Clip::RecordBreak;
    else if (game.status>Status::Running) clip=game.status==Status::Fall?Clip::Defeat:Clip::ObstacleHit;
    else if (b.surface<0) {
        if (b.launched || (before==Clip::Takeoff && continuing && b.vy>0)) clip=Clip::Takeoff;
        else clip=b.vy>0?Clip::Jump:Clip::Fall;
    } else if (b.slide) {
        clip=(before==Clip::Slide || (before==Clip::SlideEnter && !continuing))?Clip::Slide:Clip::SlideEnter;
    } else if (game.landing>0) {
        clip=game.landing>.16 || (before==Clip::HardLanding && continuing)?Clip::HardLanding:Clip::Land;
    } else if (before==Clip::SlideEnter || before==Clip::Slide || (before==Clip::SlideExit && continuing)) clip=Clip::SlideExit;
    else if (before==Clip::Idle || (before==Clip::RunStart && continuing)) clip=Clip::RunStart;
    else clip=game.speed()>390.5 ? Clip::Sprint:Clip::Run;
    if (!hero && !reduced && before==Clip::SlideEnter && clip==Clip::SlideExit)
        phase=(1.-std::clamp(phase*8.,0.,1.))/6.;
    else if (!hero && !reduced && before==Clip::SlideExit && clip==Clip::SlideEnter)
        phase=(1.-std::clamp(phase*6.,0.,1.))/8.;
    else if (before!=clip || b.launched) phase=0;
}

void Stage::step() {
    if (game.status==Status::Running || jumpEdge) {
        int bits=(jumpEdge?Jump:0) | (leap?Held:0) | ((down || downEdge)? (game.body.surface<0 ? Dive:Down) : 0);
        if (practice) bits=game.guide();
        game.advance(bits);
        best=std::max(best,game.score);
    }
    jumpEdge=downEdge=false;
    phase+=Dt;
    clock+=Dt;
    if (game.status==Status::Running || game.status==Status::Ready || clip<Clip::ObstacleHit) animate();
}

int Stage::frame() const {
    auto s=Strips[int(clip)];
    const bool smooth=!hero && !reduced;
    if (smooth && (clip==Clip::SlideEnter || clip==Clip::SlideExit)) {
        const double t=std::clamp((phase+lag)*s.fps/s.count,0.,1.);
        const auto rise=Strips[int(Clip::SlideExit)];
        const double u=clip==Clip::SlideEnter?1.-t:t;
        return rise.start+int(std::round((rise.count-1)*u*u*(3.-2.*u)));
    }
    const bool center=smooth && clip>=Clip::RunStart && clip<=Clip::HardLanding && clip!=Clip::Jump;
    int count=int((phase+lag)*s.fps+1e-8+(center?.5:0.));
    bool loop=clip==Clip::Idle || clip==Clip::Slide || clip==Clip::Run || clip==Clip::Sprint;
    if (reduced && clip==Clip::Idle) count=0;
    return s.start+(loop?count%s.count:std::min(count,s.count-1));
}

void Stage::update(double dt) {
    if (paused || !std::isfinite(dt)) return;
    lag+=std::clamp(dt,0.,.25);
    while (lag+1e-10>=Dt) {
        lag=std::max(0.,lag-Dt);
        step();
    }
}
}
