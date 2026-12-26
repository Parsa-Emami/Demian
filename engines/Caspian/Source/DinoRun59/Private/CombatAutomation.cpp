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
    for (const auto& Item : caspian::lantern::Art)
    {
        const FString Name(UTF8_TO_TCHAR(Item.file));
        const FString Path = FPaths::Combine(FPaths::ProjectContentDir(),TEXT("Combat"),Name);
        const UTexture2D* Texture = FImageUtils::ImportFileAsTexture2D(Path);
        TestNotNull(Name,Texture);
        if (Texture) TestTrue(Name,FIntPoint(Texture->GetSizeX(),Texture->GetSizeY())==FIntPoint(Item.width,Item.height));
    }
    for (int Actor=0; Actor<2; ++Actor)
    {
        for (int Opponent=0; Opponent<10; ++Opponent)
        {
            caspian::lantern::Stage Duel;
            Duel.hero=Actor;
            Duel.style=Opponent;
            Duel.press(caspian::lantern::Confirm);
            Duel.draw(1280,720);
            int BossCount=0, FieldCount=0;
            for (const auto& Op : Duel.draws)
            {
                if (Op.sheet==Court || Op.sheet==West || Op.sheet==East) ++BossCount;
                if (Op.sheet==(Opponent==1 ? Background : Rooms)) ++FieldCount;
                if (Op.sheet<0) continue;
                const auto& Spec=caspian::lantern::Art[Op.sheet];
                TestTrue(TEXT("Court UV bounds"), Op.u>=0 && Op.v>=0 && Op.u+Op.du<=Spec.width && Op.v+Op.dv<=Spec.height);
            }
            TestEqual(TEXT("Boss count"),BossCount,Opponent==7?2:1);
            TestEqual(TEXT("One painted field"),FieldCount,1);
        }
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
