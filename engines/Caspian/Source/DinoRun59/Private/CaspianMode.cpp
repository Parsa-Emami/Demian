#include "CaspianMode.h"
#include "Run/Cast.h"
#include "Components/InputComponent.h"
#include "Engine/Canvas.h"
#include "Engine/Texture2D.h"
#include "ImageUtils.h"
#include "HAL/PlatformMemory.h"
#include "HAL/PlatformMisc.h"
#include "ProfilingDebugging/CsvProfiler.h"
#include "Misc/CommandLine.h"
#include "Misc/CoreDelegates.h"
#include "Misc/Parse.h"
#include "Misc/Paths.h"
#include "UObject/StrongObjectPtr.h"
#if WITH_EDITOR
#include "PracticeComparison.h"
#include "UnrealClient.h"
#endif

CSV_DEFINE_CATEGORY(Demian2D,true);

ACaspianMode::ACaspianMode()
{
    DefaultPawnClass = nullptr;
    HUDClass = ACaspianHUD::StaticClass();
    PlayerControllerClass = ACaspianController::StaticClass();
}

void ACaspianController::BeginPlay()
{
    Super::BeginPlay();
    if (!IsLocalController()) return;
    bShowMouseCursor = true;
    SetInputMode(FInputModeGameAndUI().SetHideCursorDuringCapture(false));
    uint32 Seed = 271;
    FParse::Value(FCommandLine::Get(), TEXT("RunSeed="), Seed);
    Runner.reset(Seed);
    Runner.hero = FParse::Param(FCommandLine::Get(), TEXT("Hannaneh")) ? 1 : 0;
    Runner.reduced = FParse::Param(FCommandLine::Get(), TEXT("ReducedMotion"));
    TrialStage.hero = Runner.hero;
    TrialStage.reduced = Runner.reduced;
    bCombat = FParse::Param(FCommandLine::Get(), TEXT("Combat2D"));
#if CSV_PROFILER && !UE_BUILD_SHIPPING
    if (bCombat && FParse::Param(FCommandLine::Get(), TEXT("LanternBench"))) BenchFrame = 0;
#endif
    FCoreDelegates::ApplicationWillDeactivateDelegate.AddUObject(this, &ACaspianController::Suspend);
    FCoreDelegates::ApplicationWillEnterBackgroundDelegate.AddUObject(this, &ACaspianController::Suspend);
}

void ACaspianController::EndPlay(const EEndPlayReason::Type EndPlayReason)
{
    FCoreDelegates::ApplicationWillDeactivateDelegate.RemoveAll(this);
    FCoreDelegates::ApplicationWillEnterBackgroundDelegate.RemoveAll(this);
    Super::EndPlay(EndPlayReason);
}

void ACaspianController::Suspend()
{
    Contacts.Reset();
    TrialTouches.Reset();
    TrialKeys.Reset();
    StickDirection = 0;
    TrialStage.clear();
    if (bCombat && !TrialStage.menu && !TrialStage.game.result) TrialStage.paused = true;
    Runner.cancelInput();
    if (Runner.game.status == caspian::Status::Running) Runner.paused = true;
}

void ACaspianController::SetupInputComponent()
{
    Super::SetupInputComponent();
    for (const FKey& Key : {EKeys::Tab,EKeys::J,EKeys::K,EKeys::L,EKeys::A,EKeys::D,EKeys::F,EKeys::G,EKeys::U,EKeys::C,
        EKeys::Gamepad_LeftShoulder,EKeys::Gamepad_RightShoulder,EKeys::Gamepad_FaceButton_Left,EKeys::Gamepad_FaceButton_Top,
        EKeys::Gamepad_LeftTrigger,EKeys::Gamepad_RightTrigger,EKeys::SpaceBar, EKeys::Up, EKeys::Enter, EKeys::Down,
        EKeys::One, EKeys::Two, EKeys::Left, EKeys::Right, EKeys::P, EKeys::M, EKeys::R,
        EKeys::W, EKeys::S, EKeys::Gamepad_FaceButton_Bottom, EKeys::Gamepad_FaceButton_Right,
        EKeys::Gamepad_DPad_Left, EKeys::Gamepad_DPad_Right, EKeys::Gamepad_DPad_Up, EKeys::Gamepad_DPad_Down,
        EKeys::Gamepad_Special_Right, EKeys::Gamepad_Special_Left, EKeys::LeftMouseButton})
    {
        InputComponent->BindKey(Key, IE_Pressed, this, &ACaspianController::Pressed);
        InputComponent->BindKey(Key, IE_Released, this, &ACaspianController::Released);
    }
    InputComponent->BindTouch(IE_Pressed, this, &ACaspianController::TouchStart);
    InputComponent->BindTouch(IE_Repeat, this, &ACaspianController::TouchDrag);
    InputComponent->BindTouch(IE_Released, this, &ACaspianController::TouchEnd);
}

static caspian::Action ActionFor(FKey Key)
{
    using A = caspian::Action;
    if (Key == EKeys::Down || Key == EKeys::S || Key == EKeys::Gamepad_FaceButton_Right || Key == EKeys::Gamepad_DPad_Down) return A::Slide;
    if (Key == EKeys::P || Key == EKeys::Gamepad_Special_Right) return A::Pause;
    if (Key == EKeys::M) return A::Motion;
    if (Key == EKeys::R || Key == EKeys::Gamepad_Special_Left) return A::Back;
    if (Key == EKeys::Left || Key == EKeys::Right || Key == EKeys::One || Key == EKeys::Two
        || Key == EKeys::Gamepad_DPad_Left || Key == EKeys::Gamepad_DPad_Right) return A::Switch;
    return A::Leap;
}

static int32 TrialKey(FKey Key)
{
    if (Key==EKeys::Left || Key==EKeys::A || Key==EKeys::Gamepad_DPad_Left) return caspian::lantern::Left;
    if (Key==EKeys::Right || Key==EKeys::D || Key==EKeys::Gamepad_DPad_Right) return caspian::lantern::Right;
    if (Key==EKeys::Up || Key==EKeys::W || Key==EKeys::SpaceBar || Key==EKeys::Gamepad_FaceButton_Bottom || Key==EKeys::Gamepad_DPad_Up) return caspian::lantern::Jump;
    if (Key==EKeys::J || Key==EKeys::Gamepad_FaceButton_Left) return caspian::lantern::Light;
    if (Key==EKeys::K || Key==EKeys::Gamepad_LeftShoulder) return caspian::lantern::Guard;
    if (Key==EKeys::L || Key==EKeys::Gamepad_FaceButton_Top) return caspian::lantern::Heavy;
    if (Key==EKeys::C || Key==EKeys::Gamepad_FaceButton_Right) return caspian::lantern::Dodge;
    if (Key==EKeys::F || Key==EKeys::Gamepad_RightShoulder) return caspian::lantern::Special;
    if (Key==EKeys::G || Key==EKeys::Gamepad_LeftTrigger) return caspian::lantern::Charge;
    if (Key==EKeys::U || Key==EKeys::Gamepad_RightTrigger) return caspian::lantern::Ultimate;
    if (Key==EKeys::Enter) return caspian::lantern::Confirm;
    if (Key==EKeys::One) return caspian::lantern::Swap;
    if (Key==EKeys::Two) return caspian::lantern::Cycle;
    if (Key==EKeys::P || Key==EKeys::Gamepad_Special_Right) return caspian::lantern::Pause;
    if (Key==EKeys::M) return caspian::lantern::Motion;
    if (Key==EKeys::R) return caspian::lantern::Return;
    return 0;
}

void ACaspianController::SwitchGame()
{
    Suspend();
    bCombat = !bCombat;
    if (bCombat)
    {
        TrialStage.menu = true;
        TrialStage.hero = Runner.hero;
        TrialStage.reduced = Runner.reduced;
    }
    else
    {
        if (Runner.game.status == caspian::Status::Ready) Runner.hero = TrialStage.hero;
        Runner.reduced = TrialStage.reduced;
    }
}

void ACaspianController::ReleaseTrialKey(int32 Key)
{
    if (Key!=StickDirection && !TrialKeys.FindKey(Key) && !TrialTouches.FindKey(Key)) TrialStage.release(Key);
}

static bool TrialOnly(FKey Key)
{
    return Key==EKeys::A || Key==EKeys::D || Key==EKeys::J || Key==EKeys::K || Key==EKeys::L || Key==EKeys::F || Key==EKeys::G ||
        Key==EKeys::U || Key==EKeys::C || Key==EKeys::Gamepad_LeftShoulder || Key==EKeys::Gamepad_RightShoulder ||
        Key==EKeys::Gamepad_FaceButton_Left || Key==EKeys::Gamepad_FaceButton_Top ||
        Key==EKeys::Gamepad_LeftTrigger || Key==EKeys::Gamepad_RightTrigger;
}

void ACaspianController::Pressed(FKey Key)
{
    if (Key == EKeys::LeftMouseButton)
    {
        float X = 0, Y = 0;
        if (GetMousePosition(X, Y)) PointDown(-1, X, Y);
        return;
    }
    if (Key == EKeys::Tab || (Key == EKeys::Gamepad_Special_Left && (bCombat || Runner.game.status==caspian::Status::Ready))) { SwitchGame(); return; }
    if (bCombat)
    {
        const int32 Code = TrialKey(Key);
        if (Code) { TrialKeys.Add(Key, Code); TrialStage.press(Code); }
        return;
    }
    if (TrialOnly(Key)) return;
    if ((Key == EKeys::One && Runner.hero == 0) || (Key == EKeys::Two && Runner.hero == 1)) return;
    Runner.press(ActionFor(Key), true);
}

void ACaspianController::Released(FKey Key)
{
    if (Key == EKeys::LeftMouseButton) PointUp(-1);
    else if (bCombat)
    {
        int32 Code = 0;
        if (TrialKeys.RemoveAndCopyValue(Key, Code)) ReleaseTrialKey(Code);
    }
    else if (Key!=EKeys::Tab && !TrialOnly(Key))
        Runner.press(ActionFor(Key), false);
}

void ACaspianController::PointDown(int32 Index, double X, double Y)
{
    int32 W = 0, H = 0;
    GetViewportSize(W,H);
    if (!W || !H) return;
    if (bCombat)
    {
        const int32 Code = TrialStage.hit(X/W,Y/H);
        if (Code == caspian::lantern::Return && TrialStage.menu) { SwitchGame(); return; }
        TrialTouches.Add(Index, Code);
        TrialStage.press(Code);
        return;
    }
    if (Runner.game.status == caspian::Status::Ready && X/W < .27 && Y/H < .13) { SwitchGame(); return; }
    const auto Action = Runner.hit(X/W, Y/H);
    Contacts.Add(Index, FContact{Y, Action});
    Runner.press(Action,true);
}

void ACaspianController::PointUp(int32 Index)
{
    int32 Code = 0;
    if (TrialTouches.RemoveAndCopyValue(Index, Code)) ReleaseTrialKey(Code);
    if (const auto* Contact = Contacts.Find(Index)) Runner.press(Contact->Gesture, false);
    Contacts.Remove(Index);
}

void ACaspianController::TouchStart(ETouchIndex::Type Finger, FVector Point) { PointDown(Finger,Point.X,Point.Y); }
void ACaspianController::TouchEnd(ETouchIndex::Type Finger, FVector) { PointUp(Finger); }
void ACaspianController::TouchDrag(ETouchIndex::Type Finger, FVector Point)
{
    if (bCombat)
    {
        int32 W = 0, H = 0;
        GetViewportSize(W,H);
        int32* Last = TrialTouches.Find(Finger);
        if (W && H && Last && (*Last==1 || *Last==2 || *Last==0))
        {
            const int32 Next = TrialStage.hit(Point.X/W,Point.Y/H);
            const int32 Old = *Last;
            *Last = Next==1 || Next==2 ? Next : 0;
            if (*Last!=Old) { ReleaseTrialKey(Old); TrialStage.press(*Last); }
        }
        return;
    }
    auto* Contact = Contacts.Find(Finger);
    if (Contact && Contact->Gesture == caspian::Action::Leap && Point.Y - Contact->Y > 32)
    {
        Runner.press(Contact->Gesture,false);
        Contact->Gesture = caspian::Action::Slide;
        Runner.press(Contact->Gesture,true);
    }
}

void ACaspianController::PlayerTick(float DeltaTime)
{
    Super::PlayerTick(DeltaTime);
    if (!IsLocalController()) return;
    if (!bCombat) { Runner.update(DeltaTime); return; }
#if CSV_PROFILER && !UE_BUILD_SHIPPING
    if (BenchFrame>=0) {
        if (BenchFrame==180) ConsoleCommand(TEXT("csvprofile frames=36000"), true);
        TrialStage.benchmark(FMath::Max(BenchFrame-180,0));
        CSV_CUSTOM_STAT(Demian2D,Scenario,TrialStage.hero*15+TrialStage.mode+1,ECsvCustomStatOp::Set);
        if (BenchFrame%30==0) {
            const auto Usage=FPlatformMemory::GetStats();
            CSV_CUSTOM_STAT(Demian2D,ResidentMiB,float(Usage.UsedPhysical/1048576.0),ECsvCustomStatOp::Set);
            CSV_CUSTOM_STAT(Demian2D,PeakMiB,float(Usage.PeakUsedPhysical/1048576.0),ECsvCustomStatOp::Set);
        }
        if (++BenchFrame==36780) FPlatformMisc::RequestExit(false);
        return;
    }
#endif
    const float Axis = GetInputAnalogKeyState(EKeys::Gamepad_LeftX);
    const int32 Next = Axis < -.35f ? 1 : Axis > .35f ? 2 : 0;
    if (Next!=StickDirection)
    {
        const int32 Old = StickDirection;
        StickDirection = Next;
        ReleaseTrialKey(Old);
        if (Next) TrialStage.press(Next);
    }
    TrialStage.update(DeltaTime);
}

void ACaspianHUD::BeginPlay()
{
    Super::BeginPlay();
#if WITH_EDITOR
    FString Review, Slot;
    const bool bRequested = FParse::Value(FCommandLine::Get(), TEXT("CaspianReview="), Review)
        && FParse::Value(FCommandLine::Get(), TEXT("CaspianSlot="), Slot);
    if (!bRequested && FParse::Param(FCommandLine::Get(), TEXT("game")) &&
        !FParse::Param(FCommandLine::Get(), TEXT("NullRHI")) &&
        FParse::Value(FCommandLine::Get(), TEXT("CaspianComparison="), ComparisonRun))
    {
        bool bValidId = ComparisonRun.Len()==32 && ComparisonRun.StartsWith(TEXT("capture_"));
        for (const TCHAR C : ComparisonRun.Right(24))
            bValidId &= (C>='0' && C<='9') || (C>='a' && C<='f');
        if (!bValidId) ComparisonRun.Reset();
    }
    bool bValidReview = !Review.IsEmpty() && Review.Len() <= 48;
    for (const TCHAR C : Review)
    {
        bValidReview &= (C >= 'a' && C <= 'z') || (C >= '0' && C <= '9') || C == '_';
    }
    bool bLoaded = false;
#endif
    for (const TCHAR* Name : {TEXT("Arcade.png"), TEXT("Helia.png"), TEXT("Hannaneh.png"), TEXT("Props.png"), TEXT("Kit.png")})
    {
        const FString File = FPaths::Combine(FPaths::ProjectContentDir(), TEXT("Run"), Name);
        UTexture2D* Atlas = FImageUtils::ImportFileAsTexture2D(File);
        if (!Atlas)
        {
            UE_LOG(LogTemp, Error, TEXT("Cannot load Dino Run sheet %s"), *File);
            return;
        }
        const FIntPoint Size(Atlas->GetSizeX(), Atlas->GetSizeY());
        SourceSizes.Add(Size);
#if WITH_EDITOR
        if (bRequested && bValidReview && Slot == FPaths::GetBaseFilename(Name))
        {
            const FString Path = FString::Printf(TEXT("/Game/CharacterStudio/Reviews/%s/%s/Candidate.Candidate"), *Review, *Slot);
            UTexture2D* Candidate = LoadObject<UTexture2D>(nullptr, *Path);
            if (Candidate)
            {
                const FIntPoint Pixels(Candidate->GetSizeX(), Candidate->GetSizeY());
                if (Pixels == Size || Pixels == Size * 2)
                {
                    Atlas = Candidate;
                    bLoaded = true;
                    UE_LOG(LogTemp, Display, TEXT("Dino Run art review %s on %s"), *Review, Name);
                }
            }
        }
#endif
        Sheets.Add(Atlas);
    }
#if WITH_EDITOR
    if (bRequested && !bLoaded)
    {
        UE_LOG(LogTemp, Error, TEXT("Art review rejected. Displaying original Dino Run textures."));
    }
#endif
}

#if WITH_EDITOR
void ACaspianHUD::CaptureComparison(caspian::Stage& Stage)
{
    using namespace caspian::comparison;
    if (ComparisonHold >= 6 && !FScreenshotRequest::IsScreenshotRequested())
    {
        ComparisonHold = 0;
        if (++ComparisonIndex == PerViewport)
        {
            ComparisonRun.Reset();
            FPlatformMisc::RequestExit(false);
            return;
        }
    }
    Stage = pose(ComparisonIndex);
    if (++ComparisonHold != 6) return;
    const FString Name = FString::Printf(TEXT("%d-%d-%dx%d-%d.png"), Stage.hero,
        int32(Stage.game.tick), Canvas->SizeX, Canvas->SizeY, int32(Stage.reduced));
    const FString File = FPaths::ConvertRelativePathToFull(FPaths::Combine(
        FPaths::ProjectSavedDir(), TEXT("Comparison"), ComparisonRun, TEXT("editor"), Name));
    UE_LOG(LogTemp, Display, TEXT("Caspian frame %s %d %d %d %d %d %d"), *ComparisonRun,
        Stage.hero, int32(Stage.game.tick), Stage.frame(), Canvas->SizeX, Canvas->SizeY, int32(Stage.reduced));
    FScreenshotRequest::RequestScreenshot(File, false, false, false);
}
#endif

void ACaspianHUD::DrawHUD()
{
    Super::DrawHUD();
    auto* Controller = Cast<ACaspianController>(GetOwningPlayerController());
    if (!Canvas || !Controller) return;
    if (Controller->bCombat) { DrawCombat(*Controller); return; }
    if (Sheets.Num() < caspian::CoreSheets) return;
    auto& Stage = Controller->Runner;
#if WITH_EDITOR
    if (!ComparisonRun.IsEmpty()) CaptureComparison(Stage);
#endif
    caspian::renderCast(Stage, Canvas->SizeX, Canvas->SizeY, false);
    for (const auto& Op : Stage.list)
    {
        if (Op.sheet<0)
        {
            auto Tint = FLinearColor::FromSRGBColor(FColor(uint8(Op.color>>16),uint8(Op.color>>8),uint8(Op.color)));
            Tint.A = Op.opacity;
            DrawRect(Tint,Op.x,Op.y,Op.w,Op.h);
            continue;
        }
        UTexture2D* Sheet = Sheets[Op.sheet].Get();
        const float W = SourceSizes[Op.sheet].X, H = SourceSizes[Op.sheet].Y;
        DrawTexture(Sheet,Op.x,Op.y,Op.w,Op.h,Op.u/W,Op.v/H,Op.du/W,Op.dv/H,FLinearColor(1,1,1,Op.opacity));
    }
    if (Stage.game.status==caspian::Status::Ready)
    {
        DrawRect(FLinearColor(.02f,.05f,.08f,.93f),0,0,Canvas->SizeX*.27f,Canvas->SizeY*.13f);
        DrawText(TEXT("Combat  [Tab]"),FLinearColor::White,12,Canvas->SizeY*.04f,nullptr,FMath::Clamp(Canvas->SizeX/580.f,.8f,1.8f));
    }
}

void ACaspianHUD::DrawCombat(ACaspianController& Controller)
{
    using namespace caspian::lantern;
    if (!CombatSheets.Num() && !bCombatFailed)
    {
        for (const auto& Item : caspian::lantern::Art)
        {
            const FString File = FPaths::Combine(FPaths::ProjectContentDir(), TEXT("Combat"), UTF8_TO_TCHAR(Item.file));
            UTexture2D* Atlas = FImageUtils::ImportFileAsTexture2D(File);
            if (!Atlas || FIntPoint(Atlas->GetSizeX(),Atlas->GetSizeY())!=FIntPoint(Item.width,Item.height))
            {
                UE_LOG(LogTemp, Error, TEXT("Invalid Combat 2D sheet %s"), *File);
                bCombatFailed = true;
                CombatSheets.Reset();
                break;
            }
            CombatSheets.Add(Atlas);
        }
    }
    if (CombatSheets.Num()!=SheetCount)
    {
        DrawText(TEXT("Combat atlas missing. Tab: Dino Run"), FLinearColor::White,20,50);
        return;
    }
    auto& Scene = Controller.TrialStage;
    Scene.draw(Canvas->SizeX,Canvas->SizeY);
    CSV_CUSTOM_STAT(Demian2D,Draws,int32(Scene.draws.size()),ECsvCustomStatOp::Set);
    for (const auto& Op : Scene.draws)
    {
        if (Op.sheet<0)
        {
            auto Tint=FLinearColor::FromSRGBColor(FColor(uint8(Op.color>>16),uint8(Op.color>>8),uint8(Op.color)));
            Tint.A=Op.opacity;
            DrawRect(Tint,Op.x,Op.y,Op.w,Op.h);
            continue;
        }
        UTexture2D* Image = CombatSheets[Op.sheet].Get();
        const float W = Image->GetSizeX(), H = Image->GetSizeY();
        DrawTexture(Image,Op.x,Op.y,Op.w,Op.h,Op.u/W,Op.v/H,Op.du/W,Op.dv/H,FLinearColor(1,1,1,Op.opacity));
    }
    for (const auto& Text : Scene.labels)
        DrawText(FString(UTF8_TO_TCHAR(Text.text)),FLinearColor::White,Text.x,Text.y,nullptr,Text.scale);
}
