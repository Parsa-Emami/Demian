#include "Simulation.h"
#include <cstdio>
#include <cstdlib>

int main(int argc, char** argv) {
    if (argc!=3) return 1;
    caspian::Simulation game(static_cast<unsigned>(std::strtoul(argv[1],nullptr,10)));
    int cut=std::atoi(argv[2]);
    while (game.status<=caspian::Status::Running) {
        int bits=game.tick<cut ? game.guide() : 0;
        game.advance(bits);
        const auto& b=game.body;
        const auto& e=game.course.back();
        std::printf("%d %d %d %d %d %d %d %d %d %d %d %d %d %d %d %d %d %d %.12f %.12f %.12f\n",
            game.tick,bits,int(game.status),game.score,game.combo,game.passed,game.pickups,game.nearMiss,
            game.perfect,game.landed,b.surface,b.jumps,b.slide,b.fast,e.anchor,e.offset,
            int(e.hazards.size()),int(e.gems.size()),game.distance,b.y,b.vy);
        if (!game.tick || game.tick>caspian::Limit) return 2;
    }
}
