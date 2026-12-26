#pragma once
#include "Run/Cast.h"
#include <cmath>

namespace caspian {
inline bool openingCovered(const Stage& stage, int width, int height, bool portraits) {
    if (width <= 0 || height <= 0 || stage.list.empty() || stage.list.front().sheet != 0) return false;
    const int actor = (portraits ? CoreSheets : 1) + stage.hero;
    const float ground = height * (width < height ? .715f : .756f);
    float backdrop = 0, floorEdge = 0;
    bool visible = false;
    for (const Draw& op : stage.list) {
        const bool floorTile = op.sheet == 4 && op.u == 0 && op.v == 800 && op.du == 768 && op.dv == 192;
        if (op.sheet == 0 || floorTile) {
            if (visible || op.opacity != 1 || !std::isfinite(op.x + op.y + op.w + op.h) || op.w <= 0 || op.h <= 0) return false;
            if (floorTile) {
                if (std::abs(op.y - ground) > .01f || op.x > floorEdge + .01f) return false;
                floorEdge = op.x + op.w;
            } else {
                if (op.u != 0 || op.v != 0 || op.du != 1939 || op.dv != 811 || op.x > backdrop + .01f || op.y != 0 || op.h < ground) return false;
                backdrop = op.x + op.w;
            }
        }
        if (op.sheet == actor) {
            if (backdrop < width || floorEdge < width || op.opacity <= 0 || op.w <= 0 || op.h <= 0) return false;
            visible = true;
        }
    }
    return visible;
}
}
