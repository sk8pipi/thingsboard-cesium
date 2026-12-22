[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
$operations = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\simulation'))
$localConfig = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\..\.env.video.local'))
if (-not (Test-Path -LiteralPath $localConfig -PathType Leaf)) {
    throw '找不到现有的视频验证环境配置。'
}

& (Join-Path $PSScriptRoot 'control.ps1') -Action Media
$image = 'simulation-equipment-flow-camera-status-publisher:latest'
$arguments = @('run', '--rm', '--network', 'tb-video-validation-net', '--env-file', $localConfig,
    '--mount', "type=bind,source=$operations,target=/ops,readonly", '--entrypoint', 'python',
    $image, '/ops/register-camera-batch.py')
foreach ($action in @('register', 'start')) {
    & docker @arguments $action --oilfield-expansion
    if ($LASTEXITCODE) { throw '专用视频源登记或启动失败。' }
}
