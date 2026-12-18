$ErrorActionPreference = "Stop"

$guiDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$templateDir = Split-Path -Parent $guiDir
$source = Join-Path $guiDir "GroupReportGUI.cs"
$icon = Join-Path $guiDir "app.ico"
$output = Join-Path $templateDir "GroupReportGUI.exe"
$stagedOutput = Join-Path $templateDir "GroupReportGUI.build.exe"
$pendingScript = Join-Path $guiDir "apply-pending-update.ps1"
$candidates = @(
  "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe",
  "$env:WINDIR\Microsoft.NET\Framework\v4.0.30319\csc.exe"
)
$csc = $candidates | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
if (-not $csc) {
  throw "Windows C# compiler csc.exe was not found."
}

if (Test-Path -LiteralPath $stagedOutput) {
  Remove-Item -LiteralPath $stagedOutput -Force
}

& $csc `
  /nologo `
  /target:winexe `
  /optimize+ `
  /codepage:65001 `
  /platform:anycpu `
  /reference:System.dll `
  /reference:System.Core.dll `
  /reference:System.Drawing.dll `
  /reference:System.Windows.Forms.dll `
  "/win32icon:$icon" `
  "/out:$stagedOutput" `
  $source

if ($LASTEXITCODE -ne 0) {
  throw "GUI compilation failed with exit code $LASTEXITCODE."
}

try {
  Copy-Item -LiteralPath $stagedOutput -Destination $output -Force
  Remove-Item -LiteralPath $stagedOutput -Force
  Write-Host "Built: $output"
}
catch {
  $running = @(Get-Process -Name "GroupReportGUI" -ErrorAction SilentlyContinue |
    Where-Object { $_.Path -eq $output })
  if ($running.Count -eq 0) {
    throw
  }
  $ids = ($running | ForEach-Object { $_.Id }) -join ","
  Start-Process -WindowStyle Hidden -FilePath "powershell.exe" -ArgumentList @(
    "-NoProfile",
    "-ExecutionPolicy",
    "Bypass",
    "-File",
    "`"$pendingScript`"",
    "-ProcessIds",
    "`"$ids`"",
    "-Source",
    "`"$stagedOutput`"",
    "-Destination",
    "`"$output`""
  )
  Write-Host "GUI is running. Update staged and will be applied after it closes."
  Write-Host "Staged: $stagedOutput"
}
