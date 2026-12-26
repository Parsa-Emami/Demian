#include "CoreMinimal.h"
#include "Misc/AutomationTest.h"
#include "Engine/Texture2D.h"
#include "ImageUtils.h"
#include "Misc/Paths.h"
#include "Combat/LanternStage.h"

#if WITH_DEV_AUTOMATION_TESTS
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FLanternCombatTest, "Demian.DinoRun59.Combat2D",
    EAutomationTestFlags::EditorContext | EAutomationTestFlags::EngineFilter)

bool FLanternCombatTest::RunTest(const FString&)
{
    using namespace caspian::lantern;
    int32 Index = 0;
    const FIntPoint Sizes[]={{1152,768},{Cols*Tile,Rows*Tile},{Cols*Tile,Rows*Tile},{624,456},{624,456},{320,64}};
    for (const TCHAR* Name : {TEXT("Foundry.png"),TEXT("Helia.png"),TEXT("Hannaneh.png"),TEXT("West.png"),TEXT("East.png"),TEXT("Rabbit.png")})
    {
        const FString Path = FPaths::Combine(FPaths::ProjectContentDir(),TEXT("Combat"),Name);
        const UTexture2D* Texture = FImageUtils::ImportFileAsTexture2D(Path);
        TestNotNull(Name,Texture);
        if (Texture) TestTrue(Name,FIntPoint(Texture->GetSizeX(),Texture->GetSizeY())==Sizes[Index]);
        ++Index;
    }
    for (int Actor=0; Actor<2; ++Actor)
    {
        for (int ModeId=0; ModeId<15; ++ModeId)
        {
            caspian::lantern::Stage Scene;
            Scene.mode = ModeId;
            Scene.hero = Actor;
            Scene.press(caspian::lantern::Confirm);
            Scene.press(caspian::lantern::Right);
            Scene.press(caspian::lantern::Jump);
            Scene.update(caspian::Dt);
            TestTrue(TEXT("Jump and movement"),Scene.game.y>0 && Scene.game.x>176);
            Scene.release(caspian::lantern::Right);
            Scene.draw(390,844);
            int Count=0;
            for (const auto& Op:Scene.draws) if (Op.sheet==Helia+Actor) ++Count;
            TestEqual(TEXT("One selected 2D actor"),Count,1);
            Scene.press(caspian::lantern::Pause);
            Scene.update(.1);
            TestEqual(TEXT("Pause"),Scene.game.tick,1);
        }
    }
    return true;
}
#endif
