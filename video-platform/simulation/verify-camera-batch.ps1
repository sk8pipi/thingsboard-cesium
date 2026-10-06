param(
  [ValidateRange(2,20)][int]$First = 2,
  [ValidateRange(2,20)][int]$Last = 20,
  [ValidateRange(1,60)][int]$Seconds = 2
)
$ErrorActionPreference = 'Stop'
if ($First -gt $Last) { throw 'First must not exceed Last.' }
foreach ($number in $First..$Last) {
  $stream = 'virtual-oilwell-cam-{0:000}' -f $number
  & docker run --rm --network tb-video-validation-net --entrypoint ffmpeg jrottenberg/ffmpeg:6.1-alpine -hide_banner -loglevel error -xerror -rw_timeout 15000000 -i "http://polaris-media/live/$stream/hls.m3u8" -t $Seconds -threads 1 -f null -
  if ($LASTEXITCODE -ne 0) { throw "HLS decode failed: $stream" }
  Write-Host "$stream HLS decode OK ($Seconds seconds)"
}
