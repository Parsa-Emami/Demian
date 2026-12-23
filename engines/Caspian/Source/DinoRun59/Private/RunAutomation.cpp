#include "CoreMinimal.h"
#include "Misc/AutomationTest.h"
#include "ImageUtils.h"
#include "Engine/Texture2D.h"
#include "Misc/Paths.h"
#include "Run/Stage.h"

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
                Stage.render(390,844);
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
    for (const TCHAR* Name : {TEXT("Arcade.png"), TEXT("Helia.png"), TEXT("Hannaneh.png"), TEXT("Props.png"), TEXT("Kit.png")})
    {
        const auto* Texture = FImageUtils::ImportFileAsTexture2D(FPaths::Combine(FPaths::ProjectContentDir(), TEXT("Run"), Name));
        TestNotNull(Name, Texture);
    }
    return true;
}
#endif
