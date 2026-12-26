#pragma once
#include "Stage.h"
#include <algorithm>

namespace caspian {
inline constexpr int CoreSheets = 5;
inline constexpr int CastSheets = 7;
inline constexpr int PortraitWidth = 512;
inline constexpr int PortraitHeight = 1024;

inline float runnerContact(int frame, bool grounded) {
    if (!grounded || frame < 0 || frame >= 174) return 0.f;
    int sole = 180;
    if (frame >= 14 && frame < 78) {
        const int phase = (frame - 14) % 16;
        if (phase >= 11 && phase <= 13) sole = 176;
        else if (phase == 10 || phase == 14 || (phase == 9 && frame >= 46)) sole = 178;
    }
    return .94f - sole / 192.f;
}

inline void renderCast(Stage& stage, int width, int height, bool portraits) {
    stage.render(width, height);
    if (!stage.hero && stage.game.body.surface>=0 && (!portraits || stage.game.status!=Status::Ready)) {
        const float delta=runnerContact(stage.frame(),true);
        for (auto& op : stage.list) {
            if (op.sheet!=1) continue;
            op.y+=op.h*delta;
            break;
        }
    }
    if (!portraits || width <= 0 || height <= 0) return;
    const int sheet = CoreSheets + stage.hero;
    if (stage.game.status == Status::Ready) {
        for (auto& op : stage.list) {
            if (op.sheet != stage.hero + 1) continue;
            const float center = op.x + op.w * .5f;
            const float baseline = op.y + op.h * .94f;
            const float size = op.h * .728f;
            op = {sheet, center - size * .25f, baseline - size * .991f, size * .5f, size,
                0, 0, PortraitWidth, PortraitHeight, 1, 0xffffff};
            break;
        }
        return;
    }
    if (stage.paused || stage.game.status != Status::Running) return;
    const float scale = std::min(width / 420.f, height / 430.f);
    const float x = width * .5f - 125.f * scale;
    const float y = 8.f * scale;
    const float size = 42.f * scale;
    const float padding = 1.5f * scale;
    stage.list.push_back({-1,x,y,size,size,0,0,0,0,.95f,0xffc258});
    stage.list.push_back({-1,x+padding,y+padding,size-2*padding,size-2*padding,0,0,0,0,1,0x20172c});
    stage.list.push_back({sheet,x+padding,y+padding,size-2*padding,size-2*padding,
        89,0,334,334,1,0xffffff});
}
}
