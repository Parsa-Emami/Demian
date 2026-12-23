using UnrealBuildTool;

public class DinoRun59Target : TargetRules
{
    public DinoRun59Target(TargetInfo Target) : base(Target)
    {
        Type = TargetType.Game;
        DefaultBuildSettings = BuildSettingsVersion.Latest;
        IncludeOrderVersion = EngineIncludeOrderVersion.Latest;
        ExtraModuleNames.Add("DinoRun59");
    }
}
