#include "../Source/DinoRun59/Private/PracticeComparison.h"
#include <cstdio>

int main() {
    using namespace caspian;
    constexpr Clip expected[] = {Clip::Takeoff, Clip::Jump, Clip::Fall, Clip::Land, Clip::Run,
                                 Clip::SlideEnter, Clip::Slide, Clip::SlideExit};
    for (int width : {1280,390}) {
        const int height = width==1280 ? 720 : 844;
        int index = 0;
        for (bool reduced : {false,true}) for (int hero : {0,1}) {
            for (int i=0; i<comparison::PerHero; ++i) {
                const int tick = comparison::Ticks[i];
                auto stage = comparison::pose(index++);
                if (stage.hero!=hero || stage.reduced!=reduced) return 2;
                if (stage.game.tick!=tick || stage.game.status!=Status::Running || stage.clip!=expected[i]) return 1;
                renderCast(stage,width,height,false);
                std::printf("{\"width\":%d,\"height\":%d,\"hero\":%d,\"reduced\":%d,\"tick\":%d,"
                            "\"score\":%d,\"clip\":%d,\"slot\":%d,\"draws\":[", width,height,hero,int(reduced),
                            tick,stage.game.score,int(stage.clip),stage.frame());
                bool first = true;
                for (const auto& d : stage.list) {
                    std::printf("%s[%d,%.9g,%.9g,%.9g,%.9g,%.9g,%.9g,%.9g,%.9g,%.9g,%u]",
                        first?"":",",d.sheet,d.x,d.y,d.w,d.h,d.u,d.v,d.du,d.dv,d.opacity,unsigned(d.color));
                    first = false;
                }
                std::puts("]}");
            }
        }
        if (index!=comparison::PerViewport) return 3;
    }
}
