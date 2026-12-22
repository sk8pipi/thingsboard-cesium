param(
  [ValidateSet('Panel', 'Start', 'Stop', 'Status', 'Media', 'Guard', 'Credential')]
  [string]$Action = 'Panel',
  [guid]$GuardId
)

$ErrorActionPreference = 'Stop'
$OutputEncoding = [Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
$compose = @('compose', '-f', (Join-Path $PSScriptRoot 'compose.yaml'))
$controlPath = $PSCommandPath
$videoManager = Join-Path $PSScriptRoot '..\manage-video-platform.ps1'
$simulationRoot = if ($env:OILFIELD_SIMULATION_ROOT) { $env:OILFIELD_SIMULATION_ROOT } else { 'E:\simulationEquipment' }
$feeders = @('camera-02', 'camera-03')
$setupMarker = Join-Path $env:LOCALAPPDATA 'ThingsBoardOilfieldDemo\initialized.json'
$legacyCredential = Join-Path $env:LOCALAPPDATA 'ThingsBoardOilfieldDemo\gateway.dpapi'
$credentialPath = Join-Path $env:LOCALAPPDATA 'ThingsBoardOilfieldDemo\container-gateway.dpapi'
$tbHttp = if ($env:OILFIELD_TB_HTTP) { $env:OILFIELD_TB_HTTP.TrimEnd('/') } else { 'http://127.0.0.1:8080' }

function Invoke-OilfieldCompose {
  & docker @compose @args
  if ($LASTEXITCODE) { throw ('油田 Compose 执行失败，退出码 ' + $LASTEXITCODE) }
}

function Test-OilfieldContainer {
  param([string]$ContainerName)
  # Windows PowerShell 5.1 turns redirected native stderr into a terminating
  # error under Stop. A missing container is a normal cold-start condition.
  $ErrorActionPreference = 'Continue'
  $state = & docker inspect --format '{{.State.Running}}' $ContainerName 2>$null
  return ($LASTEXITCODE -eq 0 -and $state -eq 'true')
}

function Test-OilfieldNetwork {
  $ErrorActionPreference = 'Continue'
  & docker network inspect --format '{{.Name}}' video-iot-net 2>$null | Out-Null
  return ($LASTEXITCODE -eq 0)
}

function Start-OilfieldMedia {
  if (-not (Test-OilfieldNetwork)) {
    & docker network create video-iot-net | Out-Null
    if ($LASTEXITCODE) { throw '无法创建 video-iot-net' }
  }
  if (-not (Test-OilfieldContainer 'mediamtx-local')) {
    $mediaCompose = Join-Path $simulationRoot 'virtual-devices\camera\docker-compose.yml'
    if (-not (Test-Path -LiteralPath $mediaCompose)) { throw '找不到现有 MediaMTX Compose，请检查 OILFIELD_SIMULATION_ROOT' }
    & docker compose -f $mediaCompose up -d --no-recreate mediamtx
    if ($LASTEXITCODE) { throw 'MediaMTX 启动失败' }
  }

  if ((Test-OilfieldContainer 'tb-video-validation-polaris-wvp-1') -and
      (Test-OilfieldContainer 'tb-video-validation-polaris-media-1')) {
    & $videoManager -Action validate
  } else {
    & $videoManager -Action start
  }

  Invoke-OilfieldCompose up -d --wait --wait-timeout 55 @feeders
  Write-Host '二号、三号油田 RTSP 源已通过 H.264 探测'
}

function Get-OilfieldCredential {
  param([switch]$Refresh)
  if (-not $Refresh -and (Test-Path -LiteralPath $credentialPath)) {
    return ConvertTo-SecureString ([IO.File]::ReadAllText($credentialPath))
  }
  if (-not $Refresh -and (Test-Path -LiteralPath $legacyCredential)) {
    return ConvertTo-SecureString ([IO.File]::ReadAllText($legacyCredential))
  }

  Add-Type -AssemblyName System.Windows.Forms
  Add-Type -AssemblyName System.Drawing
  $prompt = New-Object Windows.Forms.Form
  $prompt.Text = '输入现有油田 Gateway 令牌'
  $prompt.StartPosition = 'CenterScreen'
  $prompt.ClientSize = New-Object Drawing.Size(400, 115)
  $prompt.TopMost = $true
  $inputBox = New-Object Windows.Forms.TextBox
  $inputBox.UseSystemPasswordChar = $true
  $inputBox.AccessibleName = 'oilfield-demo-gw-01 访问令牌'
  $inputBox.SetBounds(12, 12, 375, 28)
  $confirm = New-Object Windows.Forms.Button
  $confirm.Text = '连接'
  $confirm.DialogResult = [Windows.Forms.DialogResult]::OK
  $confirm.SetBounds(190, 60, 95, 30)
  $cancel = New-Object Windows.Forms.Button
  $cancel.Text = '取消'
  $cancel.DialogResult = [Windows.Forms.DialogResult]::Cancel
  $cancel.SetBounds(290, 60, 95, 30)
  $prompt.Controls.AddRange(@($inputBox, $confirm, $cancel))
  $prompt.AcceptButton = $confirm
  $prompt.CancelButton = $cancel

  try {
    if ($prompt.ShowDialog() -ne [Windows.Forms.DialogResult]::OK -or -not $inputBox.Text.Trim()) {
      throw '尚未提供现有油田 Gateway 的令牌'
    }
    $saved = ConvertTo-SecureString $inputBox.Text.Trim() -AsPlainText -Force
    New-Item -ItemType Directory -Path (Split-Path $credentialPath) -Force | Out-Null
    [IO.File]::WriteAllText($credentialPath, ($saved | ConvertFrom-SecureString))
    return $saved
  } finally {
    $inputBox.Clear()
    $prompt.Dispose()
  }
}

function Set-OilfieldContainerCredential {
  param([Security.SecureString]$Credential)
  $docker = (Get-Command docker -ErrorAction Stop).Source
  $process = New-Object Diagnostics.Process
  $process.StartInfo = New-Object Diagnostics.ProcessStartInfo
  $process.StartInfo.FileName = $docker
  $process.StartInfo.Arguments = 'compose -f "' + $compose[2] +
    '" exec -T gateway python -c "import os,sys; from pathlib import Path; os.umask(0o077); path = Path(''/run/oilfield/gateway.new''); path.write_bytes(sys.stdin.buffer.read().strip()); path.replace(''/run/oilfield/gateway'')"'
  $process.StartInfo.UseShellExecute = $false
  $process.StartInfo.CreateNoWindow = $true
  $process.StartInfo.RedirectStandardInput = $true
  $bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($Credential)
  try {
    [void]$process.Start()
    $process.StandardInput.Write([Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr))
    $process.StandardInput.Close()
    if (-not $process.WaitForExit(12000)) {
      $process.Kill()
      throw 'Gateway 容器接收凭据超时'
    }
    if ($process.ExitCode) { throw 'Gateway 容器未接受运行时凭据' }
  } finally {
    $process.Dispose()
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
  }
}

function Assert-OilfieldThingsBoard {
  try {
    $response = Invoke-WebRequest -UseBasicParsing -Uri "$tbHttp/api/auth/user" -TimeoutSec 5
    if ($response.StatusCode -eq 200 -and $response.Headers['Content-Type'] -match 'application/json') { return }
  } catch {
    if ($_.Exception.Response -and [int]$_.Exception.Response.StatusCode -in 401, 403) { return }
  }
  throw 'ThingsBoard API 不可用。请使用现有本地启动方式，并核对 HTTP 与 MQTT 配置。'
}

function Test-OilfieldGatewayHealthy {
  # Only exec in a running service. It can still stop between ps and exec.
  $ErrorActionPreference = 'Continue'
  $running = & docker @compose ps --status running -q gateway 2>$null
  if ($LASTEXITCODE -ne 0 -or -not $running) { return $false }
  & docker @compose exec -T gateway python /app/simulator.py --health 2>$null | Out-Null
  return ($LASTEXITCODE -eq 0)
}

function Watch-OilfieldGateway {
  param([guid]$Id)
  $ready = [Threading.EventWaitHandle]::OpenExisting("Local\OilfieldDemoReady-$Id")
  $abortStart = [Threading.EventWaitHandle]::OpenExisting("Local\OilfieldDemoAbort-$Id")
  $gatewayLock = [Threading.Mutex]::new($false, 'Local\ThingsBoardOilfieldDemoGateway')
  $ownsLock = $false
  try {
    try { $ownsLock = $gatewayLock.WaitOne(0) } catch [Threading.AbandonedMutexException] { $ownsLock = $true }
    if (-not $ownsLock) { return }
    [void]$ready.Set()
    $deadline = [DateTime]::UtcNow.AddMinutes(3)
    $started = $false
    do {
      $container = & docker @compose ps -q gateway 2>$null
      if ($LASTEXITCODE -ne 0 -or ($started -and -not $container)) { return }
      $started = $started -or [bool]$container
      if ($abortStart.WaitOne(2000)) { return }
    } while ($started -or [DateTime]::UtcNow -lt $deadline)
  } finally {
    if ($ownsLock) { $gatewayLock.ReleaseMutex() }
    $gatewayLock.Dispose()
    $ready.Dispose()
    $abortStart.Dispose()
  }
}

function Test-OilfieldInitialized {
  try {
    $marker = Get-Content -LiteralPath $setupMarker -Raw -Encoding UTF8 -ErrorAction Stop | ConvertFrom-Json -ErrorAction Stop
    return ($marker.version -eq 1 -and $marker.gateway -ceq 'oilfield-demo-gw-01' -and $marker.deviceCount -eq 57)
  } catch {
    return $false
  }
}

function Start-OilfieldSimulator {
  if (-not (Test-OilfieldInitialized)) { throw '油田资产、设备和大屏尚未完成一次性初始化。请先运行初始化流程，再启动模拟。' }
  Assert-OilfieldThingsBoard
  if (Test-OilfieldGatewayHealthy) {
    Start-OilfieldMedia
    Write-Host '油田设备模拟已在运行'
    return
  }

  $credential = Get-OilfieldCredential
  Start-OilfieldMedia
  $id = [guid]::NewGuid()
  $ready = [Threading.EventWaitHandle]::new($false, [Threading.EventResetMode]::ManualReset, "Local\OilfieldDemoReady-$id")
  $abortStart = [Threading.EventWaitHandle]::new($false, [Threading.EventResetMode]::ManualReset, "Local\OilfieldDemoAbort-$id")
  $guard = $null
  $openedGateway = $false
  try {
    $shell = Join-Path $PSHOME 'powershell.exe'
    if (-not (Test-Path -LiteralPath $shell)) { $shell = Join-Path $PSHOME 'pwsh.exe' }
    $arguments = '-NoProfile -ExecutionPolicy Bypass -File "' + $controlPath + '" -Action Guard -GuardId ' + $id
    $guard = Start-Process -FilePath $shell -ArgumentList $arguments -WindowStyle Hidden -PassThru
    if (-not $ready.WaitOne(12000)) {
      throw '未获得 Gateway 运行锁。请先停止仍在运行的旧版或异常模拟程序。'
    }
    $openedGateway = $true
    Invoke-OilfieldCompose up -d gateway
    Set-OilfieldContainerCredential $credential

    for ($i = 0; $i -lt 35; $i++) {
      if (Test-OilfieldGatewayHealthy) {
        Write-Host 'ThingsBoard 已确认模拟设备遥测请求'
        return
      }
      Start-Sleep -Seconds 1
    }
    throw 'Gateway 遥测确认超时。请检查 ThingsBoard MQTT 连接和现有 Gateway 凭据。'
  } catch {
    if ($openedGateway) { & docker @compose stop gateway | Out-Null }
    [void]$abortStart.Set()
    throw
  } finally {
    $ready.Dispose()
    $abortStart.Dispose()
    if ($guard) { $guard.Dispose() }
  }
}

function Show-OilfieldPanel {
  Add-Type -AssemblyName System.Windows.Forms
  Add-Type -AssemblyName System.Drawing
  [Windows.Forms.Application]::EnableVisualStyles()
  $form = New-Object Windows.Forms.Form
  $form.Text = '油田演示'
  $form.StartPosition = 'CenterScreen'
  $form.ClientSize = New-Object Drawing.Size(640, 380)
  $form.Font = New-Object Drawing.Font('Microsoft YaHei UI', 10)
  $output = New-Object Windows.Forms.TextBox
  $output.Multiline = $true
  $output.ScrollBars = 'Vertical'
  $output.ReadOnly = $true
  $output.SetBounds(18, 70, 604, 290)
  $output.Anchor = 'Top,Bottom,Left,Right'
  $form.Controls.Add($output)
  $buttons = @()
  $controls = @(
    @{ Text = '启动模拟'; Action = 'Start' },
    @{ Text = '停止模拟'; Action = 'Stop' },
    @{ Text = '查看状态'; Action = 'Status' }
  )
  foreach ($item in $controls) {
    $button = New-Object Windows.Forms.Button
    $button.Text = $item.Text
    $button.Tag = $item.Action
    $button.SetBounds((18 + 116 * $buttons.Count), 18, 104, 34)
    $form.Controls.Add($button)
    $buttons += $button
  }

  $runner = @{ Process = $null; Streams = @() }
  $timer = New-Object Windows.Forms.Timer
  $timer.Interval = 400
  $timer.Add_Tick({
    if (-not $runner.Process.HasExited) { return }
    $timer.Stop()
    $result = ($runner.Streams | ForEach-Object { $_.GetAwaiter().GetResult() }) -join [Environment]::NewLine
    $output.Text += [Environment]::NewLine + $result
    if ($runner.Process.ExitCode) { $output.Text += [Environment]::NewLine + '操作未完成，请查看上方结果。' }
    $runner.Process.Dispose()
    $runner.Process = $null
    foreach ($button in $buttons) { $button.Enabled = $true }
  })
  foreach ($button in $buttons) {
    $button.Add_Click({
      param($sender, $eventArgs)
      $startInfo = New-Object Diagnostics.ProcessStartInfo
      $startInfo.FileName = Join-Path $PSHOME 'powershell.exe'
      if (-not (Test-Path -LiteralPath $startInfo.FileName)) { $startInfo.FileName = Join-Path $PSHOME 'pwsh.exe' }
      $startInfo.Arguments = '-NoProfile -ExecutionPolicy Bypass -File "' + $controlPath + '" -Action ' + $sender.Tag
      $startInfo.UseShellExecute = $false
      $startInfo.CreateNoWindow = $true
      $startInfo.RedirectStandardOutput = $true
      $startInfo.RedirectStandardError = $true
      $startInfo.StandardOutputEncoding = [Text.Encoding]::UTF8
      $startInfo.StandardErrorEncoding = [Text.Encoding]::UTF8
      try {
        $runner.Process = [Diagnostics.Process]::Start($startInfo)
        $runner.Streams = @($runner.Process.StandardOutput.ReadToEndAsync(), $runner.Process.StandardError.ReadToEndAsync())
        foreach ($control in $buttons) { $control.Enabled = $false }
        $output.Text = $sender.Text + '中…'
        $timer.Start()
      } catch {
        $output.Text = $_.Exception.Message
      }
    })
  }
  $form.Add_FormClosing({
    param($sender, $eventArgs)
    if ($runner.Process -and -not $runner.Process.HasExited) { $eventArgs.Cancel = $true }
  })
  [void]$form.ShowDialog()
  $timer.Dispose()
  $form.Dispose()
}

if ($Action -eq 'Panel') {
  Show-OilfieldPanel
  return
}
if ($Action -eq 'Credential') {
  Get-OilfieldCredential -Refresh | Out-Null
  return
}
& docker info --format '{{.ServerVersion}}' 2>$null | Out-Null
if ($LASTEXITCODE) { throw 'Docker 引擎未就绪，请启动 Docker Desktop' }
switch ($Action) {
  'Guard' { Watch-OilfieldGateway $GuardId }
  'Media' { Start-OilfieldMedia }
  'Start' { Start-OilfieldSimulator }
  'Stop' { Invoke-OilfieldCompose stop }
  'Status' {
    $initialization = if (Test-OilfieldInitialized) { '已完成' } else { '尚未完成' }
    Write-Host ('租户初始化 ' + $initialization)
    Invoke-OilfieldCompose ps -a
  }
}
