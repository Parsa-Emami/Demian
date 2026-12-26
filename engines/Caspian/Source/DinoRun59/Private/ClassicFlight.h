#pragma once
#include <algorithm>
#include <cmath>

namespace caspian {
inline float runnerLift(int tick, bool running, bool sliding, bool reduced) {
    if (!running || sliding) return 0;
    const double t = std::clamp(tick / 12., 0., 1.);
    return float(t * t * (3 - 2 * t) * (.078 + (reduced ? 0 : .008 * std::sin(tick * .075))));
}
inline float combatLift(int tick, bool moving, bool reduced) {
    return moving ? float(5 + (reduced ? 0 : .62 * std::sin(tick * .075))) : 0;
}
}
