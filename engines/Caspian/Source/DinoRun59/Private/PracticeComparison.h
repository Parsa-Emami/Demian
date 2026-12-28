#pragma once
#include "Run/Cast.h"

namespace caspian::comparison {
inline constexpr std::array<int, 8> Ticks = {4,12,24,36,60,68,80,96};
inline constexpr int PerHero = int(Ticks.size());

inline Stage pose(int hero, int tick, bool reduced) {
    Stage stage;
    stage.reset(271);
    stage.hero = hero;
    stage.reduced = reduced;
    for (int step=1; step<=tick; ++step) {
        if (step==1 || step==2) stage.press(Action::Leap, step==1);
        if (step==65 || step==89) stage.press(Action::Slide, step==65);
        stage.update(Dt);
    }
    return stage;
}
}
