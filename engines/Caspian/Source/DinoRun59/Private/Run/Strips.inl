enum class Clip { Idle, RunStart, Run, Sprint, SlideEnter, Slide, SlideExit, Takeoff, Jump, Fall, Land, HardLanding, ObstacleHit, Defeat, RecordBreak };
constexpr Strip Strips[] = {
    {0, 8, 6.4},
    {8, 6, 28.799999999999997},
    {14, 32, 40},
    {46, 32, 46},
    {78, 4, 32},
    {82, 8, 10},
    {90, 10, 60},
    {100, 6, 36},
    {106, 8, 32},
    {114, 8, 32},
    {122, 8, 50},
    {130, 8, 34.78260869565217},
    {138, 8, 32},
    {146, 12, 36},
    {158, 16, 42.666666666666664},
};
constexpr int Columns=14, Rows=13;
