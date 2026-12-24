#pragma once
#include "CoreMinimal.h"
#include "GameFramework/GameModeBase.h"
#include "GameFramework/PlayerController.h"
#include "GameFramework/HUD.h"
#include "InputCoreTypes.h"
#include "Run/Stage.h"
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
};
