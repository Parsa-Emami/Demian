#include "Cast.h"
#include <emscripten/emscripten.h>

static caspian::Stage stage;
static bool portraits = true;
extern "C" {
EMSCRIPTEN_KEEPALIVE void begin(unsigned seed,int hero,int guide) {
    stage.reset(seed);
    stage.hero=hero==1;
    stage.practice=guide!=0;
}
EMSCRIPTEN_KEEPALIVE void cast(int enabled) { portraits = enabled != 0; }
EMSCRIPTEN_KEEPALIVE void key(int action,int pressed) {
    if (action>=0 && action<=5) stage.press(caspian::Action(action),pressed!=0);
}
EMSCRIPTEN_KEEPALIVE int touch(double x,double y) { return int(stage.hit(x,y)); }
EMSCRIPTEN_KEEPALIVE void advance(double elapsed) { stage.update(elapsed); }
EMSCRIPTEN_KEEPALIVE int paint(int width,int height) {
    caspian::renderCast(stage,width,height,portraits);
    return int(stage.list.size());
}
EMSCRIPTEN_KEEPALIVE const caspian::Draw* data() { return stage.list.data(); }
EMSCRIPTEN_KEEPALIVE int readout(int i) {
    const auto& g=stage.game;
    const int fields[]={g.tick,g.score,int(g.status),stage.hero,int(stage.clip),stage.frame(),stage.paused,
        g.combo,g.body.jumps,g.body.slide,g.body.fast,stage.reduced,g.passed};
    return i>=0 && i<int(std::size(fields))?fields[i]:-1;
}
}
