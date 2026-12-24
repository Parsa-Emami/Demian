param(
    [ValidateSet('Check','Win64','Wasm')]
    [string]$Target = 'Check'
)
$ErrorActionPreference = 'Stop'
$Root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$Project = Join-Path $Root 'DinoRun59.uproject'
if (-not $env:UE_ROOT) { throw 'Set UE_ROOT to the Unreal 5.9 installation directory' }
$Engine = Join-Path $env:UE_ROOT 'Engine'
$Version = Get-Content -Raw (Join-Path $Engine 'Build/Build.version') | ConvertFrom-Json
if ($Version.MajorVersion -ne 5 -or $Version.MinorVersion -ne 9) { throw 'Unreal 5.9 required' }
$Editor = Join-Path $Engine 'Binaries/Win64/UnrealEditor-Cmd.exe'
$Build = Join-Path $Engine 'Build/BatchFiles/Build.bat'
$Automation = Join-Path $Engine 'Build/BatchFiles/RunUAT.bat'
$Run = Join-Path $Root ('Saved/Acceptance/' + [guid]::NewGuid().ToString('N'))
$Report = Join-Path $Run 'Tests'
New-Item -ItemType Directory -Path $Report | Out-Null

function Invoke-CaspianTool([string]$Program, [string[]]$Options) {
    & $Program @Options
    if ($LASTEXITCODE -ne 0) { throw "$Program failed with exit code $LASTEXITCODE" }
}

Invoke-CaspianTool $Build @('DinoRun59Editor','Win64','Development',"-Project=$Project",'-WaitMutex')
$Common = @($Project,'-unattended','-NoSound','-NullRHI','-NoSplash','-stdout','-nop4')
Invoke-CaspianTool $Editor ($Common + @('-run=DataValidation'))
Invoke-CaspianTool $Editor ($Common + @('-ExecCmds=Automation RunTests Demian.DinoRun59',
    '-TestExit=Automation Test Queue Empty',"-ReportExportPath=$Report"))
$Results = Get-Content -Raw (Join-Path $Report 'index.json') | ConvertFrom-Json
$Passed = @($Results.tests | Where-Object { $_.state -eq 'Success' } | ForEach-Object { $_.fullTestPath })
if ($Results.failed -ne 0 -or $Passed -notcontains 'Demian.DinoRun59.Replay' -or
    $Passed -notcontains 'Demian.DinoRun59.Assets') { throw "Incomplete Unreal automation in $Report" }
Write-Host "Editor automation passed in $Report"
if ($Target -eq 'Check') { return }

if ($Target -eq 'Wasm') {
    Invoke-CaspianTool $Automation @('Turnkey','-command=VerifySdk','-platform=Wasm')
}
$Destination = Join-Path $Run $Target
Invoke-CaspianTool $Automation @('BuildCookRun',"-project=$Project","-platform=$Target",'-clientconfig=Shipping',
    '-noP4','-unattended','-build','-cook','-map=/Engine/Maps/Entry','-stage','-pak','-iostore','-package',
    '-archive',"-archivedirectory=$Destination")
$Pattern = if ($Target -eq 'Wasm') { '*.wasm' } else { 'DinoRun59*.exe' }
$Artifacts = @(Get-ChildItem -Path $Destination -File -Recurse)
if (-not ($Artifacts | Where-Object { $_.Name -like $Pattern -and $_.Length -gt 0 })) {
    throw "Missing $Target executable"
}
if ($Target -eq 'Wasm' -and -not ($Artifacts | Where-Object { $_.Extension -eq '.html' })) {
    throw 'Missing web launcher'
}
$Artifacts | Get-FileHash -Algorithm SHA256 | ConvertTo-Json | Set-Content (Join-Path $Run 'archive.json')
Write-Host "Packaged for manual playtesting in $Destination"
