using UnrealBuildTool;

public class DinoRun59EditorTarget : TargetRules
{
    public DinoRun59EditorTarget(TargetInfo Target) : base(Target)
    {
        Type = TargetType.Editor;
        DefaultBuildSettings = BuildSettingsVersion.Latest;
        IncludeOrderVersion = EngineIncludeOrderVersion.Latest;
        ExtraModuleNames.Add("DinoRun59");
    }
}
