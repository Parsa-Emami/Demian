#include "CoreMinimal.h"
#include "Misc/AutomationTest.h"
#include "ImageUtils.h"
#include "Engine/Texture2D.h"
#include "Misc/Paths.h"
#include "Run/Cast.h"

#if WITH_DEV_AUTOMATION_TESTS
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FDinoRunReplay, "Demian.DinoRun59.Replay",
    EAutomationTestFlags::EditorContext | EAutomationTestFlags::EngineFilter)

bool FDinoRunReplay::RunTest(const FString&)
{
    for (int Hero = 0; Hero < 2; ++Hero)
    {
        caspian::Stage Stage;
        Stage.hero = Hero;
        Stage.practice = true;
        Stage.press(caspian::Action::Leap, true);
        for (int Index = 0; Index < caspian::Limit; ++Index)
        {
            Stage.update(caspian::Dt);
            if (Index % 100 == 0)
            {
                caspian::renderCast(Stage,390,844,true);
                TestTrue(TEXT("Draw list"), !Stage.list.empty());
            }
        }
        TestEqual(TEXT("End tick"), Stage.game.tick, 54000);
        TestEqual(TEXT("Reference score"), Stage.game.score, 697148);
        TestTrue(TEXT("Completed"), Stage.game.status == caspian::Status::Complete);
    }
    return true;
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FDinoRunAssets, "Demian.DinoRun59.Assets",
    EAutomationTestFlags::EditorContext | EAutomationTestFlags::EngineFilter)

bool FDinoRunAssets::RunTest(const FString&)
{
    for (const TCHAR* Name : {TEXT("Arcade.png"), TEXT("Helia.png"), TEXT("Hannaneh.png"), TEXT("Props.png"), TEXT("Kit.png"),
        TEXT("HeliaSelect.png"), TEXT("HannanehSelect.png"), TEXT("HeliaMotion.png"), TEXT("HannanehMotion.png")})
    {
        const auto* Texture = FImageUtils::ImportFileAsTexture2D(FPaths::Combine(FPaths::ProjectContentDir(), TEXT("Run"), Name));
        TestNotNull(Name, Texture);
        if (Texture && (FString(Name).EndsWith(TEXT("Motion.png")) || FString(Name) == TEXT("Helia.png") || FString(Name) == TEXT("Hannaneh.png")))
        {
            TestEqual(TEXT("Runner atlas width"), Texture->GetSizeX(), 14 * 192);
            TestEqual(TEXT("Runner atlas height"), Texture->GetSizeY(), 13 * 192);
        }
        if (Texture && FString(Name).EndsWith(TEXT("Select.png")))
        {
            TestEqual(TEXT("Portrait width"), Texture->GetSizeX(), caspian::PortraitWidth);
            TestEqual(TEXT("Portrait height"), Texture->GetSizeY(), caspian::PortraitHeight);
        }
    }
    return true;
}
#endif
