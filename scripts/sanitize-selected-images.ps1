param(
  [Parameter(Mandatory = $true)]
  [string]$MediaDirectory
)

$ErrorActionPreference = "Stop"

if (-not (Test-Path -LiteralPath $MediaDirectory -PathType Container)) {
  throw "Media directory not found: $MediaDirectory"
}

$resolvedMedia = (Resolve-Path -LiteralPath $MediaDirectory).Path
Add-Type -AssemblyName System.Drawing

$files = Get-ChildItem -LiteralPath $resolvedMedia -File |
  Where-Object { $_.Name -match '^selected-\d+\.(jpe?g|png|bmp)$' }

$count = 0
foreach ($file in $files) {
  $extension = $file.Extension.ToLowerInvariant()
  $targetFormat = switch ($extension) {
    ".png" { [System.Drawing.Imaging.ImageFormat]::Png }
    ".bmp" { [System.Drawing.Imaging.ImageFormat]::Bmp }
    default { [System.Drawing.Imaging.ImageFormat]::Jpeg }
  }
  $temporary = Join-Path $file.DirectoryName (
    ".sanitize-" + [Guid]::NewGuid().ToString("N") + $extension
  )

  $bytes = [System.IO.File]::ReadAllBytes($file.FullName)
  $inputStream = New-Object System.IO.MemoryStream(, $bytes)
  $sourceImage = $null
  $bitmap = $null
  $graphics = $null
  try {
    $sourceImage = [System.Drawing.Image]::FromStream($inputStream, $true, $true)
    $bitmap = [System.Drawing.Bitmap]::new(
      [int]$sourceImage.Width,
      [int]$sourceImage.Height,
      [System.Drawing.Imaging.PixelFormat]::Format32bppArgb
    )
    $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
    $graphics.CompositingMode = [System.Drawing.Drawing2D.CompositingMode]::SourceCopy
    $graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
    $graphics.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    $graphics.DrawImage(
      $sourceImage,
      [System.Drawing.Rectangle]::new(0, 0, $bitmap.Width, $bitmap.Height),
      0,
      0,
      $sourceImage.Width,
      $sourceImage.Height,
      [System.Drawing.GraphicsUnit]::Pixel
    )
    $bitmap.Save($temporary, $targetFormat)
  }
  finally {
    if ($null -ne $graphics) { $graphics.Dispose() }
    if ($null -ne $bitmap) { $bitmap.Dispose() }
    if ($null -ne $sourceImage) { $sourceImage.Dispose() }
    if ($null -ne $inputStream) { $inputStream.Dispose() }
  }

  if (-not (Test-Path -LiteralPath $temporary -PathType Leaf)) {
    throw "Failed to sanitize image: $($file.Name)"
  }
  Move-Item -LiteralPath $temporary -Destination $file.FullName -Force
  $count += 1
}

Write-Output "Sanitized $count image file(s)."
