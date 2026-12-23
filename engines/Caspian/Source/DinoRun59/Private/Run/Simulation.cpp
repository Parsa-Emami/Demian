#include "Simulation.h"
#include <algorithm>
#include <cmath>

namespace caspian {
constexpr double Acceleration = 5.2 * Dt;
constexpr int Ramp = int((730 - 355) / Acceleration);

double Simulation::speed() const { return std::min(730.0,355+tick*Acceleration); }

double distanceAt(int tick) {
    double r=std::min(tick,Ramp);
    return (r*355+r*(r+1)*0.5*Acceleration+(tick-r)*730)*Dt;
}

Pressure pressure(int tick) {
    struct Pace { int at,base,width; };
    static constexpr Pace table[] = {{0,102,17},{10,89,15},{25,78,14},{45,71,12},{75,64,10},
        {110,59,9},{155,55,8},{220,51,7},{320,48,5},{480,46,4}};
    double time=tick*Dt;
    int i=0;
    while (i<9 && time>=table[i+1].at) ++i;
    auto a=table[i],b=table[std::min(9,i+1)];
    double t=i==9 ? 0 : (time-a.at)/(b.at-a.at);
    return {i+1, a.base+(b.base-a.base)*t, a.width+(b.width-a.width)*t};
}

static double triangle(int t,int period) {
    int phase=(t%period+period)%period;
    return 1-std::abs(2.0*phase/period-1);
}

double Encounter::platformY(int tick) const {
    return platform.y+24*triangle(tick-anchor,64);
}

Box Threat::pose(int tick) const {
    Box result=rect;
    int t=tick-at;
    if (type==Prop::Cart) result.x+=26-std::clamp(t+26,0,54);
    if (type==Prop::Swing) result.y+=8*triangle(t,38);
    if (type==Prop::Drop) result.y+=std::max(0,68-std::clamp(t+42,0,42)*2);
    return result;
}

Box Threat::bounds(int tick) const {
    auto p=pose(tick);
    return {p.x+3,p.y+2,p.w-6,p.h-4};
}

static bool swept(Box a,Box b,Box c,Box d) {
    double first=0,last=1;
    auto axis=[&](double delta,double next,double span,double other) {
        double v=next-delta;
        if (!v) return delta>-span && delta<other;
        double entry=(-span-delta)/v,exit=(other-delta)/v;
        first=std::max(first,std::min(entry,exit));
        last=std::min(last,std::max(entry,exit));
        return first<last;
    };
    return axis(a.x-c.x,b.x-d.x,a.w,c.w) && axis(a.y-c.y,b.y-d.y,a.h,c.h);
}

bool Threat::hits(Box from,Box to,int tick) const {
    if (type==Prop::Stride) return to.x+to.w>rect.x+3 && from.x<rect.x+rect.w-3 && (to.y>3 || to.h<54);
    return swept(from,to,bounds(tick-1),bounds(tick));
}

Box Body::box(double d,double altitude) const { return {d-14,altitude+3,28,slide?31.0:54.0}; }

static bool inside(Box r,double x) { return x>=r.x && x<r.x+r.w; }

void Body::advance(const Encounter* support,int tick,int bits) {
    impact=0;
    launched=false;
    const bool floor=!support;
    const bool platform=support && inside(support->platform,distanceAt(tick));
    const int id=floor ? 0 : (platform ? support->anchor : -1);
    const double height=platform ? support->platformY(tick) : 0;
    if (surface!=id) surface=-1;
    if (surface!=-1) {
        y=height; vy=0; grace=6; jumps=0; fast=false;
    }
    bool jump=(bits&Jump)!=0;
    buffer=jump ? 8 : std::max(0,buffer-1);
    bool air=surface==-1 && !grace;
    if (buffer && !(bits&(Down|Dive)) && (!air || (jump && jumps<2))) {
        jumps=air ? 2 : 1;
        vy=650*(air ? .83 : 1);
        surface=-1; grace=buffer=0; fast=false; launched=true;
    }
    if (surface==-1) {
        if ((bits&Dive) && !fast) {
            fast=true;
            vy=std::min(vy,-570.0);
            grace=0;
        }
        double start=y,ratio=vy/650;
        double gravity=1750;
        if (ratio>0 && !(bits&Held)) gravity*=1.65;
        if ((bits&Held) && std::abs(ratio)<.18) {
            double t=std::abs(ratio)/.18;
            gravity*=.65+(1-.65)*(t*t*(3-2*t));
        }
        vy-=(gravity+(fast?1300:0))*Dt;
        y+=vy*Dt;
        if (id!=-1 && start>=(platform?support->platformY(tick-1):0) && y<=height && vy<=0) {
            impact=-vy; surface=id; y=height; vy=0; fast=false; grace=6; jumps=0;
        } else grace=std::max(0,grace-1);
    }
    slide=surface!=-1 && (bits&(Down|Dive));
}

void Simulation::award(int points) {
    combo=std::min(8,combo+1);
    peak=std::max(peak,combo);
    expires=tick+180;
    bonus+=points*combo;
}

void Simulation::resolve(Box from,Box to) {
    for (auto& encounter : course) {
        for (auto& h : encounter.hazards) {
            if (h.scored) continue;
            if (h.hits(from,to,tick)) {
                status=h.attacker ? Status::Attack : Status::Collision;
                return;
            }
            Box r=h.bounds(tick);
            if (h.type!=Prop::Stride && to.x<r.x+r.w && to.x+to.w>r.x) {
                h.clearance=std::min(h.clearance,std::max({to.y-r.y-r.h,r.y-to.y-to.h,0.0}));
            }
            if (r.x+r.w<to.x) {
                h.scored=true; ++passed;
                if (h.clearance<=4) { ++perfect; award(15); }
                else if (h.clearance<=12) { ++nearMiss; award(10); }
            }
        }
        auto gap=encounter.gap;
        if (gap.w && !encounter.crossed && to.x>gap.x+gap.w && body.surface!=-1) {
            encounter.crossed=true; ++passed;
        }
        if (body.surface==encounter.anchor && body.impact>=200 && body.impact<=660 && !encounter.landed) {
            encounter.landed=true; ++landed; award(10);
        }
        for (auto& g : encounter.gems) {
            if (!g.collected && swept(from,to,g.rect,g.rect)) {
                g.collected=true; ++pickups; award(g.points);
            }
        }
    }
}

void Simulation::advance(int bits) {
    if (status>Status::Running || (status==Status::Ready && !(bits&Jump))) return;
    status=Status::Running;
    previousY=body.y;
    double prior=distance;
    ++tick;
    prepare();
    distance=distanceAt(tick);
    if (tick>=expires) combo=0;
    const Encounter* support=nullptr;
    for (const auto& e : course) if (inside(e.gap,distance)) support=&e;
    body.advance(support,tick,bits);
    landing=body.launched?0:std::max(0.0,landing-Dt);
    if (body.impact>=200) landing=body.impact>=740 ? .23 : .16;
    if (body.y < -108) status=Status::Fall;
    else resolve(body.box(prior,previousY),body.box(distance,body.y));
    score=int(distance/10)+bonus;
    if (tick>=Limit && status==Status::Running) status=Status::Complete;
    while (!course.empty() && course.front().anchor<tick-84) course.erase(course.begin());
}
}
