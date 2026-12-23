enum class Prop { CoffeeCrate, Chair, Suitcase, TrafficCone, PlantPot, BookStack, Barrel, FloorFan, Pendant, HangingSign, ServingTray, Pipe, Cart, Swing, Drop, Charge, Pounce, Shutter, Stride, Stack, Awning };
enum class Pattern { Crate, Overhead, Pit, Cart, Swing, Lift, Drop, Pair, Charge, Pounce, Canopy, Convoy, Triple, DoubleGap, Hurdles, Tunnel, Passage, Release, Underpass, Weave, Slalom, Spring, Plunge, Squeeze, Switchback, Vault, Skyline, Airlock, Hop, Rhythm, Cascade, Volley, None };
constexpr Shape Props[] = {
    {Prop::CoffeeCrate, 30, 38, 0},
    {Prop::Chair, 30, 54, 0},
    {Prop::Suitcase, 48, 34, 0},
    {Prop::TrafficCone, 30, 46, 0},
    {Prop::PlantPot, 36, 52, 0},
    {Prop::BookStack, 40, 42, 0},
    {Prop::Barrel, 40, 50, 0},
    {Prop::FloorFan, 44, 56, 0},
    {Prop::Pendant, 48, 24, 44},
    {Prop::HangingSign, 64, 26, 43},
    {Prop::ServingTray, 58, 20, 42},
    {Prop::Pipe, 70, 22, 44},
};
constexpr Chain Chains[] = {
    {Pattern::Passage, 48, {{Prop::Stride, 0, 38, 72, 0, 42, 25}, {Prop::Stride, 16, 38, 72, 0, 42, 25}}, {}},
    {Pattern::Release, 56, {{Prop::Shutter, 0, 50, 152, 39, 14, 25}, {Prop::Stride, 19, 38, 72, 0, 42, 25}, {Prop::Stride, 30, 38, 72, 0, 42, 50}}, {{-10, 11, 4}}},
    {Pattern::Underpass, 60, {{Prop::Stride, 0, 38, 72, 0, 42, 25}, {Prop::Shutter, 20, 50, 152, 39, 14, 25}, {Prop::ServingTray, 30, 56, 20, 42, 14, 50}}, {{11, 42, 4}}},
    {Pattern::Weave, 73, {{Prop::Shutter, 0, 50, 152, 39, 14, 25}, {Prop::Stride, 18, 38, 72, 0, 42, 25}, {Prop::Swing, 35, 55, 24, 40, 14, 50}, {Prop::Shutter, 44, 50, 152, 39, 14, 25}}, {{-10, 10, 4}, {28, 54, 4}}},
    {Pattern::Slalom, 82, {{Prop::Stride, 0, 38, 72, 0, 42, 25}, {Prop::Shutter, 17, 50, 152, 39, 14, 25}, {Prop::Swing, 26, 55, 24, 40, 14, 50}, {Prop::Stride, 44, 38, 72, 0, 42, 25}, {Prop::Stride, 54, 38, 72, 0, 42, 25}}, {{9, 36, 4}}},
    {Pattern::Spring, 80, {{Prop::Shutter, 0, 50, 152, 39, 14, 25}, {Prop::Cart, 27, 46, 39, 0, 94, 25}, {Prop::CoffeeCrate, 38, 36, 44, 0, 94, 50}}, {{-10, 10, 4}, {13, 53, 2}}},
    {Pattern::Plunge, 65, {{Prop::Drop, 0, 38, 42, 0, 94, 25}, {Prop::Shutter, 27, 50, 152, 39, 14, 25}, {Prop::Pipe, 37, 60, 25, 41, 14, 50}}, {{-14, 9, 2}, {10, 17, 8}, {18, 49, 4}}},
    {Pattern::Squeeze, 74, {{Prop::TrafficCone, 0, 32, 38, 0, 94, 25}, {Prop::Shutter, 27, 50, 152, 39, 14, 25}, {Prop::Stride, 46, 38, 72, 0, 42, 50}}, {{-14, 9, 2}, {10, 17, 8}, {18, 37, 4}}},
    {Pattern::Switchback, 92, {{Prop::Shutter, 0, 50, 152, 39, 14, 25}, {Prop::Drop, 27, 38, 42, 0, 94, 25}, {Prop::Shutter, 54, 50, 152, 39, 14, 50}, {Prop::Swing, 62, 55, 24, 40, 14, 25}}, {{-10, 10, 4}, {13, 36, 2}, {37, 44, 8}, {45, 74, 4}}},
    {Pattern::Vault, 73, {{Prop::TrafficCone, 0, 32, 38, 0, 103, 25}, {Prop::Stack, 13, 47, 134, 0, 158, 25}, {Prop::Cart, 28, 46, 39, 0, 94, 50}, {Prop::CoffeeCrate, 36, 36, 44, 0, 94, 25}}, {{-14, 0, 2}, {2, 45, 2}}},
    {Pattern::Skyline, 74, {{Prop::Cart, 0, 46, 39, 0, 103, 25}, {Prop::Stack, 10, 47, 134, 0, 158, 25}, {Prop::Stack, 19, 47, 134, 0, 158, 50}, {Prop::CoffeeCrate, 29, 36, 44, 0, 94, 25}, {Prop::TrafficCone, 36, 32, 38, 0, 94, 25}}, {{-14, 0, 2}, {2, 45, 2}}},
    {Pattern::Airlock, 93, {{Prop::TrafficCone, 0, 32, 38, 0, 103, 25}, {Prop::Stack, 12, 47, 134, 0, 158, 25}, {Prop::Stack, 22, 47, 134, 0, 158, 50}, {Prop::Shutter, 54, 50, 152, 39, 14, 25}, {Prop::ServingTray, 64, 56, 20, 42, 14, 25}}, {{-14, 0, 2}, {2, 30, 2}, {31, 45, 8}, {46, 76, 4}}},
    {Pattern::Hop, 48, {{Prop::TrafficCone, 0, 32, 38, 0, 80, 25}, {Prop::Awning, 1, 56, 29, 151, 0, 0}, {Prop::TrafficCone, 9, 32, 38, 0, 80, 50}, {Prop::Awning, 10, 56, 29, 151, 0, 0}}, {{-11, -7, 2}}},
    {Pattern::Rhythm, 85, {{Prop::TrafficCone, 0, 32, 38, 0, 80, 25}, {Prop::Awning, 1, 56, 29, 151, 0, 0}, {Prop::CoffeeCrate, 8, 36, 44, 0, 80, 50}, {Prop::CoffeeCrate, 41, 36, 44, 0, 80, 25}, {Prop::Awning, 42, 56, 29, 151, 0, 0}, {Prop::TrafficCone, 50, 32, 38, 0, 80, 25}}, {{-11, -7, 2}, {30, 34, 2}}},
    {Pattern::Cascade, 66, {{Prop::Shutter, 0, 50, 152, 39, 14, 25}, {Prop::ServingTray, 9, 56, 20, 42, 14, 25}, {Prop::Swing, 18, 55, 24, 40, 14, 50}, {Prop::Pipe, 27, 60, 25, 41, 14, 25}, {Prop::Shutter, 36, 50, 152, 39, 14, 25}}, {{-12, 49, 4}}},
    {Pattern::Volley, 53, {{Prop::Cart, 0, 46, 39, 0, 94, 25}, {Prop::CoffeeCrate, 6, 36, 44, 0, 94, 25}, {Prop::Drop, 12, 38, 42, 0, 94, 50}, {Prop::TrafficCone, 18, 32, 38, 0, 94, 25}}, {{-13, 27, 2}}},
};
