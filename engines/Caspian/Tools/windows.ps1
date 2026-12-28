param(
    [ValidateSet('Check','Review','Compare','Win64','Wasm','Both')]
    [string]$Target = 'Check',
    [ValidatePattern('^[a-z][a-z0-9_]{0,47}$')]
    [string]$ReviewId = 'helia_run'
)
$ErrorActionPreference = 'Stop'
$Root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$Project = Join-Path $Root 'DinoRun59.uproject'
if (-not $env:UE_ROOT) {
    $Default = Join-Path $env:ProgramFiles 'Epic Games/UE_5.9'
    if (Test-Path (Join-Path $Default 'Engine/Build/Build.version')) { $env:UE_ROOT = $Default }
}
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
    $Passed -notcontains 'Demian.DinoRun59.Assets' -or $Passed -notcontains 'Demian.DinoRun59.Combat2D') { throw "Incomplete Unreal automation in $Report" }
Write-Host "Editor automation passed in $Report"
if ($Target -eq 'Check') { return }
if ($Target -eq 'Compare') {
    Invoke-CaspianTool 'node' @((Join-Path $Root 'Tools/compare.mjs'), '--editor')
    return
}

if ($Target -eq 'Review') {
    $Studio = Join-Path $Root 'Saved/ModelStudio'
    $Collection = Join-Path $Studio 'collection.json'
    $Index = Get-Content -Raw $Collection | ConvertFrom-Json
    if ($Index.reviews.id -notcontains $ReviewId) { throw "Review missing from collection" }
    $Script = Join-Path $Root 'Tools/review_collection.py'
    $Receipt = Join-Path $Studio 'editor-import.json'
    if (Test-Path $Receipt) { Move-Item $Receipt (Join-Path $Run 'previous-import.json') }
    Invoke-CaspianTool $Editor @($Project,'-run=pythonscript',"-script=$Script",'-unattended','-nop4','-stdout')
    $Imported = Get-Content -Raw $Receipt | ConvertFrom-Json
    if ($Imported.source -ne (Get-FileHash $Collection -Algorithm SHA256).Hash -or
        $Imported.loaded.Count -ne $Index.reviews.Count -or $Imported.loaded -notcontains $ReviewId) {
        throw 'Incomplete Unreal import'
    }
    $Entry = Get-Content -Raw (Join-Path $Studio "$ReviewId/review.json") | ConvertFrom-Json
    $Launch = Join-Path $Engine 'Binaries/Win64/UnrealEditor.exe'
    if ($Entry.slot) {
        $Preview = @($Project,'-game','-RunSeed=271',"-CaspianReview=$ReviewId","-CaspianSlot=$($Entry.slot)")
        if ($Entry.slot -eq 'Hannaneh') { $Preview += '-Hannaneh' }
        Invoke-CaspianTool $Launch $Preview
    } else {
        Write-Host "Open /Game/CharacterStudio/Reviews/$ReviewId/Concept in the Content Browser"
        Invoke-CaspianTool $Launch @($Project)
    }
    return
}

$Platforms = if ($Target -eq 'Both') { @('Win64','Wasm') } else { @($Target) }
foreach ($Platform in $Platforms) {
    if ($Platform -eq 'Wasm') {
        Invoke-CaspianTool $Automation @('Turnkey','-command=VerifySdk','-platform=Wasm')
    }
    $Destination = Join-Path $Run $Platform
    Invoke-CaspianTool $Automation @('BuildCookRun',"-project=$Project","-platform=$Platform",'-clientconfig=Shipping',
        '-noP4','-unattended','-build','-cook','-map=/Engine/Maps/Entry','-stage','-pak','-iostore','-package',
        '-archive',"-archivedirectory=$Destination")
    $Pattern = if ($Platform -eq 'Wasm') { '*.wasm' } else { 'DinoRun59*.exe' }
    $Artifacts = @(Get-ChildItem -Path $Destination -File -Recurse)
    if (-not ($Artifacts | Where-Object { $_.Name -like $Pattern -and $_.Length -gt 0 })) {
        throw "Missing $Platform executable"
    }
    if ($Platform -eq 'Wasm' -and -not ($Artifacts | Where-Object { $_.Extension -eq '.html' })) {
        throw 'Missing web launcher'
    }
    $Artifacts | Get-FileHash -Algorithm SHA256 | ConvertTo-Json | Set-Content (Join-Path $Run "archive-$Platform.json")
    Write-Host "Packaged for manual playtesting in $Destination"
}
