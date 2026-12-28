#pragma once
#include "CoreMinimal.h"
#include "GameFramework/GameModeBase.h"
#include "GameFramework/PlayerController.h"
#include "GameFramework/HUD.h"
#include "InputCoreTypes.h"
#include "Run/Stage.h"
#include "Combat/LanternStage.h"
#include "CaspianMode.generated.h"

class UTexture2D;

UCLASS()
class ACaspianMode final : public AGameModeBase
{
    GENERATED_BODY()
public:
    ACaspianMode();
};

UCLASS()
class ACaspianController final : public APlayerController
{
    GENERATED_BODY()
public:
    caspian::Stage Runner;
    caspian::lantern::Stage TrialStage;
    bool bCombat = false;
    void SwitchGame();
    virtual void SetupInputComponent() override;
    virtual void PlayerTick(float DeltaTime) override;
    virtual void BeginPlay() override;
    virtual void EndPlay(const EEndPlayReason::Type EndPlayReason) override;
private:
    struct FContact {
        double Y;
        caspian::Action Gesture;
    };
    TMap<int32,FContact> Contacts;
    TMap<int32,int32> TrialTouches;
    TMap<FKey,int32> TrialKeys;
    int32 StickDirection = 0;
    int32 BenchFrame = -1;
    void ReleaseTrialKey(int32 Key);
    void Pressed(FKey Key);
    void Released(FKey Key);
    void TouchStart(ETouchIndex::Type Finger, FVector Point);
    void TouchDrag(ETouchIndex::Type Finger, FVector Point);
    void TouchEnd(ETouchIndex::Type Finger, FVector Point);
    void PointDown(int32 Index, double X, double Y);
    void PointUp(int32 Index);
    void Suspend();
};

UCLASS()
class ACaspianHUD final : public AHUD
{
    GENERATED_BODY()
public:
    virtual void BeginPlay() override;
    virtual void DrawHUD() override;
private:
    UPROPERTY(Transient)
    TArray<TObjectPtr<UTexture2D>> Sheets;
    TArray<FIntPoint> SourceSizes;
    UPROPERTY(Transient)
    TArray<TObjectPtr<UTexture2D>> CombatSheets;
    bool bCombatFailed = false;
    void DrawCombat(ACaspianController& Controller);
#if WITH_EDITOR
    FString ComparisonRun;
    int32 ComparisonIndex = 0;
    int32 ComparisonHold = 0;
    void CaptureComparison(caspian::Stage& Stage);
#endif
};
