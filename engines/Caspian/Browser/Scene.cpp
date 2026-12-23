#include "Stage.h"
#include <emscripten/emscripten.h>

namespace {
caspian::Stage scene;
caspian::Mark objects[128];
}
extern "C" {
EMSCRIPTEN_KEEPALIVE caspian::Mark* marks() { return objects; }
EMSCRIPTEN_KEEPALIVE const caspian::Draw* draws() { return scene.list.data(); }
EMSCRIPTEN_KEEPALIVE int project(double width,double height,double floor,double distance,double time,
    double y,double platform,double dimension,int flags,int frame,int count) {
    if (count<0 || count>int(std::size(objects)) || frame>=174 || width<=0 || height<=0 ||
        width>16384 || height>16384 || floor<=0 || floor>=height) return -1;
    scene.hero=(flags&1)?0:1;
    scene.reduced=(flags&2)!=0;
    scene.game.body.surface=(flags&4)?0:-1;
    scene.game.body.slide=(flags&8)!=0;
    scene.game.status=(flags&16)?caspian::Status::Running:caspian::Status::Ready;
    scene.game.distance=distance;
    scene.game.body.y=y;
    scene.clock=time;
    scene.project({width,height,floor,platform,dimension,(flags&32)!=0,frame},objects,count);
    return int(scene.list.size());
}
}
