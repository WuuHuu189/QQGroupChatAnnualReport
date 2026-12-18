param(
  [Parameter(Mandatory = $true)]
  [string]$ProcessIds,
  [Parameter(Mandatory = $true)]
  [string]$Source,
  [Parameter(Mandatory = $true)]
  [string]$Destination
)

$ErrorActionPreference = "Stop"
$templateRoot = (Resolve-Path -LiteralPath (Split-Path -Parent $PSScriptRoot)).Path
$prefix = $templateRoot + [IO.Path]::DirectorySeparatorChar
$sourcePath = [IO.Path]::GetFullPath($Source)
$destinationPath = [IO.Path]::GetFullPath($Destination)

if (-not $sourcePath.StartsWith($prefix, [StringComparison]::OrdinalIgnoreCase)) {
  throw "Unexpected staged source: $sourcePath"
}
if (-not $destinationPath.StartsWith($prefix, [StringComparison]::OrdinalIgnoreCase)) {
  throw "Unexpected destination: $destinationPath"
}

$ids = @($ProcessIds.Split(',') | ForEach-Object {
  $value = 0
  if ([int]::TryParse($_.Trim(), [ref]$value)) { $value }
})
$deadline = (Get-Date).AddHours(2)
while ((Get-Date) -lt $deadline) {
  $running = $false
  foreach ($id in $ids) {
    $process = Get-Process -Id $id -ErrorAction SilentlyContinue
    if ($process -and $process.Path -eq $destinationPath) {
      $running = $true
      break
    }
  }
  if (-not $running) { break }
  Start-Sleep -Seconds 2
}

if (-not (Test-Path -LiteralPath $sourcePath -PathType Leaf)) {
  throw "Staged GUI update is missing: $sourcePath"
}

$stillRunning = $false
foreach ($id in $ids) {
  $process = Get-Process -Id $id -ErrorAction SilentlyContinue
  if ($process -and $process.Path -eq $destinationPath) {
    $stillRunning = $true
    break
  }
}
if ($stillRunning) {
  throw "Timed out waiting for the running GUI to close."
}

Copy-Item -LiteralPath $sourcePath -Destination $destinationPath -Force
Remove-Item -LiteralPath $sourcePath -Force
