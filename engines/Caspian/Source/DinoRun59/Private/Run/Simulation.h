#pragma once
#include <array>
#include <cstdint>
#include <vector>

namespace caspian {
constexpr int Frequency = 60;
constexpr double Dt = 1.0 / Frequency;
constexpr int Limit = 54000;
constexpr int Lead = 150;
constexpr double Foot = 86;
constexpr int Jump = 1, Held = 2, Down = 4, Dive = 8;
enum class Prop;
enum class Pattern;
struct Shape { Prop type; int w,h,y; };
struct Element { Prop type; int offset,w,h,y,rewardY,value; };
struct Command { int first,last,bits; };
struct Chain {
    Pattern kind;
    int recovery;
    Element elements[6];
    Command inputs[4];
};
#include "Catalog.inl"

struct Box { double x=0,y=0,w=0,h=0; };
struct Threat {
    Box rect;
    Prop type;
    int at;
    bool scored=false;
    double clearance=1e9;
    int attacker=0;
    Box pose(int tick) const;
    Box bounds(int tick) const;
    bool hits(Box from, Box to, int tick) const;
};
struct Gem { Box rect; int points; bool collected=false; };
struct Encounter {
    int anchor=0;
    Pattern kind=Pattern::None;
    std::vector<Threat> hazards;
    std::vector<Gem> gems;
    Box gap, platform;
    int offset=0;
    bool crossed=false, landed=false;
    double platformY(int tick) const;
    int witness(int tick, int shift) const;
};

struct Body {
    double y=0,vy=0,impact=0;
    int surface=0, grace=6, buffer=0, jumps=0;
    bool slide=false,fast=false,launched=false;
    void advance(const Encounter* support, int tick, int bits);
    Box box(double distance,double altitude) const;
};

enum class Status { Ready, Running, Collision, Attack, Fall, Complete };
struct Pressure { int wave; double interval,spread; };
double distanceAt(int tick);
Pressure pressure(int tick);
class Simulation {
public:
    explicit Simulation(std::uint32_t seed=271) : randomState(seed) {}
    void advance(int bits);
    int guide() const;
    int tick=0, score=0, bonus=0, combo=0, expires=0, passed=0, pickups=0;
    int perfect=0, nearMiss=0, landed=0, peak=0;
    double distance=0,previousY=0, landing=0;
    Status status=Status::Ready;
    Body body;
    std::vector<Encounter> course;
    double speed() const;
private:
    std::uint32_t randomState;
    int next=Lead, sequence=0;
    Pattern previous=Pattern::None;
    double random();
    void award(int points);
    void prepare();
    Encounter create(int anchor, Pattern kind, int wave);
    void resolve(Box from, Box to);
};
}
