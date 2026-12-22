param(
    [Parameter(Mandatory)][string]$ArcturusJar,
    [Parameter(Mandatory)][string]$OutputDirectory
)

$ErrorActionPreference = 'Stop'
$repository = (Resolve-Path (Join-Path $PSScriptRoot '../../..')).Path
$maps = Join-Path $repository 'cms/world/lido'
$core = (Resolve-Path -LiteralPath $ArcturusJar).Path
$output = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($OutputDirectory)
$classes = Join-Path $output ('lido-classes-' + [Guid]::NewGuid().ToString('N'))
$resources = Join-Path $classes 'lido'
New-Item -ItemType Directory -Path $resources -Force | Out-Null
$sources = @(Get-ChildItem -LiteralPath (Join-Path $PSScriptRoot 'src/com/hitty/lido') -Filter '*.java' | Select-Object -ExpandProperty FullName)
& javac --release 17 -encoding UTF-8 -cp $core -d $classes @sources
if ($LASTEXITCODE) { throw 'Falló la compilación de Lido.' }
foreach ($name in 'pool.json','diving.json') {
    Copy-Item -LiteralPath (Join-Path $maps $name) -Destination $resources
}
$artifact = Join-Path $output 'HittyLido.jar'
& jar cf $artifact -C $classes . -C $PSScriptRoot plugin.json
if ($LASTEXITCODE) { throw 'Falló el empaquetado de Lido.' }
Write-Output $artifact
