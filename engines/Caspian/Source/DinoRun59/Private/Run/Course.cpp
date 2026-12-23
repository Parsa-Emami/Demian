#include "Simulation.h"
#include <algorithm>
#include <cmath>

namespace caspian {
using enum Pattern;
using Pool=std::vector<Pattern>;

static Pool extend(Pool a,const Pool& b) {
    a.insert(a.end(),b.begin(),b.end());
    return a;
}

static std::array<Pool,10> pools() {
    Pool opening={Crate,Overhead,Pit};
    auto moving=extend(opening,{Cart,Swing,Lift,Drop,Pair});
    auto rush=extend(moving,{Charge,Pounce,Canopy,Convoy});
    auto peak=extend(rush,{Triple,DoubleGap,Hurdles,Tunnel});
    Pool finale={Convoy,Tunnel,Triple,Hurdles,Canopy,DoubleGap,Pair,Pounce,Charge,Swing,Lift,Drop};
    for (auto& chain : Chains) finale.push_back(chain.kind);
    Pool storm={Tunnel,Hurdles,DoubleGap,Pounce,Charge,Triple,Spring,Plunge,Release,Underpass,Squeeze,Weave,Slalom,Vault,Hop,Rhythm,Skyline,Airlock,Switchback,Cascade,Volley};
    Pool surge={DoubleGap,Tunnel,Hurdles,Spring,Plunge,Squeeze,Weave,Slalom,Switchback,Skyline,Airlock,Hop,Rhythm,Volley,Cascade,Vault};
    Pool climax={DoubleGap,Weave,Slalom,Switchback,Skyline,Airlock,Hop,Rhythm,Volley,Cascade,Vault};
    return {opening,extend(moving,{Passage,Underpass}),extend(rush,{Passage,Release,Underpass,Volley}),
        extend(peak,{Underpass,Release,Spring,Plunge,Hop,Vault}),finale,storm,surge,climax,
        extend(climax,{Skyline,Cascade,Volley}),extend(climax,{Cascade,Volley,Skyline,Volley,Cascade})};
}

static const Chain* chainFor(Pattern kind) {
    return kind>=Passage && kind<None ? &Chains[int(kind)-int(Passage)] : nullptr;
}

static bool low(Pattern k) {
    return k==Overhead || k==Swing || k==Canopy || k==Tunnel || k==Pounce;
}

static int interval(int at,Pattern kind,double fraction) {
    const auto* chain=chainFor(kind);
    int rest=chain?chain->recovery:(kind==DoubleGap?89:kind==Tunnel?68:low(kind)?48:54);
    auto p=pressure(at);
    return std::max(rest,int(std::round(p.interval+fraction*p.spread)));
}

int Encounter::witness(int tick,int shift) const {
    int t=tick-anchor-shift;
    if (auto* chain=chainFor(kind)) {
        for (auto c : chain->inputs) {
            if (t>=c.first && t<=c.last && c.bits) return c.bits | ((c.bits==Held && t==c.first)?Jump:0);
        }
        return 0;
    }
    if (low(kind)) return t>=-12 && t<=18+hazards.back().at-anchor ? Down : 0;
    if (kind==DoubleGap) {
        if (t< -6 || t>59) return 0;
        return ((t== -6 || t==18)?Jump:0) | (t!=17?Held:0);
    }
    return t< -14 || t>30 ? 0 : Held | (t== -14?Jump:0);
}

static bool safe(const Encounter& e,int shift) {
    Body body;
    int end=e.anchor+interval(e.anchor,e.kind,0)-18;
    for (int tick=e.anchor-18; tick<end; ++tick) {
        double x=distanceAt(tick),y=body.y;
        body.advance(x>=e.gap.x && x<e.gap.x+e.gap.w ? &e:nullptr,tick,e.witness(tick,shift));
        if (body.y< -108) return false;
        auto from=body.box(distanceAt(tick-1),y),to=body.box(x,body.y);
        for (const auto& h : e.hazards) if (h.hits(from,to,tick)) return false;
    }
    double tail=distanceAt(end-1)-14;
    for (const auto& h : e.hazards) if (h.pose(end-1).x+h.rect.w>tail) return false;
    return body.surface==0;
}

double Simulation::random() {
    randomState=randomState*1664525u+1013904223u;
    return double(randomState)/4294967296.0;
}

Encounter Simulation::create(int at,Pattern kind,int wave) {
    Encounter e;
    e.anchor=at; e.kind=kind;
    auto place=[&](int offset,Prop type,double w,double h,double y=0,int attacker=0) {
        e.hazards.push_back({{distanceAt(at+offset),y,w,h},type,at+offset,false,1e9,attacker});
    };
    auto prop=[&](int offset,int index) {
        auto p=Props[index];
        place(offset,p.type,p.w,p.h,p.y);
    };
    if (auto* chain=chainFor(kind)) {
        for (auto p : chain->elements) {
            if (!p.w) continue;
            place(p.offset,p.type,p.w,p.h,p.y);
            if (p.value) e.gems.push_back({{distanceAt(at+p.offset)+12,double(p.rewardY),12,16},p.value});
        }
        return e;
    }
    bool arc=kind==DoubleGap, duck=low(kind);
    double x=distanceAt(at);
    if (kind==Pit || kind==Lift || arc) {
        int span=arc ? 54 : 16+wave+int(random()*4);
        double width=distanceAt(at+span)-x;
        e.gap={x,0,width,0};
        if (kind==Lift) e.platform={x+24,32,width-48,8};
    } else if (kind==Charge || kind==Pounce) {
        place(0,duck?Prop::Pounce:Prop::Charge,40,58,duck?44:0,1+int(random()*2));
    } else if (duck) {
        if (kind==Swing) place(0,Prop::Swing,54,24,41);
        else prop(0,wave==1 ? 8 : 8+int(random()*4));
        if (kind==Canopy || kind==Tunnel) place(12,Prop::Swing,56,24,40);
        if (kind==Tunnel) prop(24,8+int(random()*4));
    } else {
        if (kind==Cart || kind==Convoy) place(0,Prop::Cart,46,39);
        else if (kind==Drop || kind==Hurdles) place(0,Prop::Drop,38,42);
        else prop(0,wave==1 ? 0 : int(random()*8));
        if (kind==Pair || kind==Convoy) prop(13,int(random()*8));
        if (kind==Triple || kind==Hurdles) {
            prop(9,int(random()*8));
            place(18,kind==Triple?Prop::TrafficCone:Prop::Cart,34,36);
        }
    }
    bool golden=random()<.16;
    constexpr int high[]={76,110,154,183,162,104};
    int step=arc?9:(e.hazards.size()>1?6:3),count=arc?6:3;
    for (int i=0;i<count;++i) {
        double y=arc?high[i]:duck?15:i==1?114:96;
        e.gems.push_back({{distanceAt(at+i*step)+10,y,12,16},golden && i==count/2?50:25});
    }
    return e;
}

void Simulation::prepare() {
    static const auto waves=pools();
    while (next<=tick+Lead) {
        auto wave=pressure(next).wave;
        const auto& choices=waves[wave-1];
        auto index=static_cast<std::size_t>(random()*choices.size());
        if (choices[index]==previous) index=(index+1)%choices.size();
        Encounter e=create(next,choices[index],wave);
        bool found=false;
        for (int shift : {0,-4,4,-8,8}) {
            if (shift< -2 && chainFor(e.kind)) continue;
            int delta=-2;
            while (delta<=2 && safe(e,shift+delta)) ++delta;
            if (delta>2) { found=true; e.offset=shift; break; }
        }
        if (!found) e=create(next,Overhead,1);
        previous=e.kind;
        next+=interval(next,e.kind,random())+(++sequence%9==0 ? 14:0);
        course.push_back(std::move(e));
    }
}

int Simulation::guide() const {
    if (!tick) return Jump;
    for (auto it=course.rbegin();it!=course.rend();++it) {
        if (it->anchor<=tick+19) return it->witness(tick+1,it->offset);
    }
    return 0;
}
}
