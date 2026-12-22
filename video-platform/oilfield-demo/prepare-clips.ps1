param([string]$Font = 'C:\Windows\Fonts\arialbd.ttf')

$ErrorActionPreference = 'Stop'
Get-Command ffmpeg -ErrorAction Stop | Out-Null
$clipDirectory = Join-Path $PSScriptRoot 'clips'
New-Item -Path $clipDirectory -ItemType Directory -Force | Out-Null
$fontCopy = [IO.Path]::GetRandomFileName()
Push-Location $clipDirectory
try {
  Copy-Item -LiteralPath $Font -Destination $fontCopy
  foreach ($number in @('02', '03')) {
    $hue = if ($number -eq '02') { 0 } else { 100 }
    $filter = "hue=h=$hue,drawtext=fontfile=${fontCopy}:text='OILFIELD $number / PROD-$number':x=36:y=32:fontsize=46:fontcolor=white:box=1:boxcolor=black@0.85:boxborderw=12,drawtext=fontfile=${fontCopy}:text='CAMERA 01  |  SIMULATED VIDEO':x=36:y=610:fontsize=32:fontcolor=white:box=1:boxcolor=black@0.85:boxborderw=10"
    & ffmpeg -y -hide_banner -loglevel error -f lavfi -i 'testsrc2=s=1280x720:r=20' -t 10 `
      -vf $filter -c:v libx264 -preset fast -crf 29 -pix_fmt yuv420p -g 40 -keyint_min 40 `
      -sc_threshold 0 -movflags '+faststart' -an "oilfield-$number-camera-01.mp4"
    if ($LASTEXITCODE) { throw "Could not encode CAMERA $number" }
  }
} finally {
  if (Test-Path -LiteralPath $fontCopy) { Remove-Item -LiteralPath $fontCopy }
  Pop-Location
}
