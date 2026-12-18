$ErrorActionPreference = "Stop"

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  throw "Node.js 18 or newer is required."
}

& node (Join-Path $PSScriptRoot "run.js") @args
exit $LASTEXITCODE
