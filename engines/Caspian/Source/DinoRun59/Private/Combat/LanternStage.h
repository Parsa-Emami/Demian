#pragma once
#include "../Run/Stage.h"

namespace caspian::lantern {
#include "Lantern.inl"
struct Exposure { int offset, count; bool loop; int end[24]; };
#include "Frames.inl"
enum Sheet { Background, Helia, Hannaneh, West, East, Rabbit, Court, Rooms, SheetCount };
struct SheetSpec { const char* file; int width,height; };
inline constexpr SheetSpec Art[] = {
    {"Foundry.png",1152,768}, {"Helia.png",Cols*Tile,Rows*Tile}, {"Hannaneh.png",Cols*Tile,Rows*Tile},
    {"West.png",624,456}, {"East.png",624,456}, {"Rabbit.png",320,64}, {"Court.png",2592,2916}, {"Rooms.jpg",1536,1024}
};
static_assert(sizeof(Art)/sizeof(Art[0])==SheetCount);
enum Command {
    Left=1, Right=2, Light=4, Heavy=8, Guard=16, Parry=32, Dodge=64, Jump=128,
    Special=256, Charge=512, Release=1024, Ultimate=2048,
    Confirm=4096, Next=8192, Previous=16384, Swap=32768, Cycle=65536,
    Pause=131072, Return=262144, Motion=524288, Difficulty=1048576
};
struct Label { const char* text; float x,y,scale; };
struct Stage {
    LanternTrial game;
    int mode=0, hero=0, style=1, difficulty=1, held=0, edges=0;
    bool menu=true, paused=false, reduced=false;
    double lag=0;
    std::vector<Draw> draws;
    std::vector<Label> labels;
    void clear();
    void press(int key);
    void release(int key);
    void update(double dt);
    void benchmark(int index);
    int hit(float x, float y) const;
    int frame() const;
    void draw(int width,int height);
};
}
