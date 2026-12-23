#pragma once
#include "Simulation.h"

namespace caspian {
struct Strip { int start,count; double fps; };
#include "Strips.inl"

struct Draw {
    int sheet;
    float x,y,w,h,u,v,du,dv,opacity;
    std::uint32_t color;
};
static_assert(sizeof(Draw)==44);
enum class Action { Leap, Slide, Switch, Pause, Back, Motion };
struct Mark {
    static constexpr int Pit=-1, Lift=-2, Bean=-3;
    float kind,x,y,w,h,value;
};
static_assert(sizeof(Mark)==24);
struct View {
    double width,height,floor,surface,size;
    bool shadow;
    int frame;
};
struct Stage {
    Simulation game;
    std::vector<Draw> list;
    std::uint32_t seed=271;
    int hero=0,best=0;
    bool paused=false,reduced=false,practice=false;
    Clip clip=Clip::Idle;
    double clock=0,phase=0,lag=0;
    int frame() const;
    void reset(std::uint32_t value);
    void press(Action action,bool held);
    void cancelInput();
    Action hit(double normalizedX,double normalizedY) const;
    void update(double dt);
    void project(const View& view,const Mark* marks,int count);
    void render(int pixelsWide,int pixelsHigh);
private:
    double startHalfWidth=.20;
    bool leap=false,jumpEdge=false,down=false,downEdge=false;
    void step();
    void animate();
};
}
