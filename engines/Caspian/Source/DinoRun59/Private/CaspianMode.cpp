#include "CaspianMode.h"
#include "Run/Cast.h"
#include "Components/InputComponent.h"
#include "Engine/Canvas.h"
#include "Engine/Texture2D.h"
#include "ImageUtils.h"
#include "Misc/CommandLine.h"
#include "Misc/CoreDelegates.h"
#include "Misc/Parse.h"
#include "Misc/Paths.h"
#include "UObject/StrongObjectPtr.h"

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
    Runner.cancelInput();
    if (Runner.game.status == caspian::Status::Running) Runner.paused = true;
}

void ACaspianController::SetupInputComponent()
{
    Super::SetupInputComponent();
    for (const FKey& Key : {EKeys::SpaceBar, EKeys::Up, EKeys::Enter, EKeys::Down,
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

void ACaspianController::Pressed(FKey Key)
{
    if (Key == EKeys::LeftMouseButton)
    {
        float X = 0, Y = 0;
        if (GetMousePosition(X, Y)) PointDown(-1, X, Y);
        return;
    }
    if ((Key == EKeys::One && Runner.hero == 0) || (Key == EKeys::Two && Runner.hero == 1)) return;
    Runner.press(ActionFor(Key), true);
}

void ACaspianController::Released(FKey Key)
{
    if (Key == EKeys::LeftMouseButton) PointUp(-1);
    else Runner.press(ActionFor(Key), false);
}

void ACaspianController::PointDown(int32 Index, double X, double Y)
{
    int32 W = 0, H = 0;
    GetViewportSize(W,H);
    if (!W || !H) return;
    const auto Action = Runner.hit(X/W, Y/H);
    Contacts.Add(Index, FContact{Y, Action});
    Runner.press(Action,true);
}

void ACaspianController::PointUp(int32 Index)
{
    if (const auto* Contact = Contacts.Find(Index)) Runner.press(Contact->Gesture, false);
    Contacts.Remove(Index);
}

void ACaspianController::TouchStart(ETouchIndex::Type Finger, FVector Point) { PointDown(Finger,Point.X,Point.Y); }
void ACaspianController::TouchEnd(ETouchIndex::Type Finger, FVector) { PointUp(Finger); }
void ACaspianController::TouchDrag(ETouchIndex::Type Finger, FVector Point)
{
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
    if (IsLocalController()) Runner.update(DeltaTime);
}

void ACaspianHUD::BeginPlay()
{
    Super::BeginPlay();
#if WITH_EDITOR
    FString Review, Slot;
    const bool bRequested = FParse::Value(FCommandLine::Get(), TEXT("CaspianReview="), Review)
        && FParse::Value(FCommandLine::Get(), TEXT("CaspianSlot="), Slot);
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
    bool bClassic = FParse::Param(FCommandLine::Get(), TEXT("ClassicCast"));
#if WITH_EDITOR
    bClassic |= bRequested;
#endif
    if (!bClassic)
    {
        TArray<TStrongObjectPtr<UTexture2D>> CastArt;
        for (const TCHAR* Name : {TEXT("HeliaMotion.png"), TEXT("HannanehMotion.png"), TEXT("HeliaSelect.png"), TEXT("HannanehSelect.png")})
        {
            const FString File = FPaths::Combine(FPaths::ProjectContentDir(), TEXT("Run"), Name);
            UTexture2D* Art = FImageUtils::ImportFileAsTexture2D(File);
            const FIntPoint Expected = CastArt.Num() < 2 ? SourceSizes[CastArt.Num() + 1]
                : FIntPoint(caspian::PortraitWidth, caspian::PortraitHeight);
            if (!Art || Art->GetSizeX() != Expected.X || Art->GetSizeY() != Expected.Y)
            {
                UE_LOG(LogTemp, Warning, TEXT("Invalid cast illustration %s. Using the classic cast."), Name);
                return;
            }
            CastArt.Emplace(Art);
        }
        for (int32 Index = 0; Index < 2; ++Index)
        {
            Sheets[Index + 1] = CastArt[Index].Get();
            Sheets.Add(CastArt[Index + 2].Get());
            SourceSizes.Emplace(caspian::PortraitWidth, caspian::PortraitHeight);
        }
    }
}

void ACaspianHUD::DrawHUD()
{
    Super::DrawHUD();
    auto* Controller = Cast<ACaspianController>(GetOwningPlayerController());
    if (!Canvas || !Controller || Sheets.Num() < caspian::CoreSheets) return;
    auto& Stage = Controller->Runner;
    caspian::renderCast(Stage, Canvas->SizeX, Canvas->SizeY, Sheets.Num() == caspian::CastSheets);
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
}
