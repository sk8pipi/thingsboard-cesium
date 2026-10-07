param(
  [ValidateSet("start", "stop", "restart", "status", "logs", "validate")]
  [string]$Action = "status"
)

$ErrorActionPreference = "Stop"

$deployDirectory = Join-Path $PSScriptRoot "deploy"
$environmentFile = Join-Path $deployDirectory ".env"
$composeFileNames = @(
  "compose.yaml",
  "compose.postgres-wvp.yaml",
  "compose.wvp-skipgit.yaml",
  "compose.web.yaml",
  "compose.web-build-fix.yaml",
  "compose.web-network.yaml"
)

if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
  throw "Docker CLI was not found. Start Docker Desktop and try again."
}

if (-not (Test-Path -LiteralPath $environmentFile)) {
  throw "Missing environment file: $environmentFile"
}

$composeArguments = @("compose", "--env-file", $environmentFile)
foreach ($composeFileName in $composeFileNames) {
  $composeArguments += @("-f", (Join-Path $deployDirectory $composeFileName))
}

function Ensure-VideoIotNetwork {
  & docker network inspect video-iot-net *> $null
  if ($LASTEXITCODE -eq 0) {
    return
  }

  & docker network create video-iot-net | Out-Null
  if ($LASTEXITCODE -ne 0) {
    throw "Failed to create Docker network video-iot-net."
  }
}
function Invoke-VideoCompose {
  param([string[]]$Arguments)

  & docker @composeArguments @Arguments
  if ($LASTEXITCODE -ne 0) {
    throw "Docker Compose failed with exit code $LASTEXITCODE."
  }
}

function Test-WvpApiReady {
  # A protected API must answer with JSON/401 without credentials. A static homepage
  # can return 200 even when the WVP Java process has failed during Redis startup.
  $apiUri = "http://127.0.0.1:18080/api/proxy/list?page=1&count=1"
  try {
    $apiResponse = Invoke-WebRequest -UseBasicParsing -Uri $apiUri -TimeoutSec 5 -ErrorAction Stop
  }
  catch {
    if ($null -eq $_.Exception.PSObject.Properties['Response']) {
      return $false
    }
    $apiResponse = $_.Exception.Response
    if ($null -eq $apiResponse) {
      return $false
    }
  }
  try {
    $contentType = $apiResponse.Headers['Content-Type']
    if ($null -eq $contentType -and $null -ne $apiResponse.PSObject.Properties['Content']) {
      # PowerShell 7 uses HttpResponseMessage for HTTP failures.
      $contentType = [string]$apiResponse.Content.Headers.ContentType
    }
    return ([int]$apiResponse.StatusCode -eq 401 -and [string]$contentType -like 'application/json*')
  }
  finally {
    if ($apiResponse -is [System.IDisposable]) { $apiResponse.Dispose() }
  }
}

function Wait-WvpApiReady {
  param([int]$Attempts = 30, [int]$IntervalSeconds = 2)
  for ($attempt = 1; $attempt -le $Attempts; $attempt++) {
    if (Test-WvpApiReady) {
      Write-Host "WVP API is reachable and requires authentication (JSON HTTP 401)."
      return
    }
    if ($attempt -lt $Attempts) { Start-Sleep -Seconds $IntervalSeconds }
  }
  throw 'WVP API is not ready. A running container or HTTP 200 homepage is insufficient. Check Redis health and WVP startup before retrying.'
}

function Test-VideoRedisHealthy {
  $redisContainerIds = @(& docker @composeArguments ps -q redis 2>$null)
  if ($LASTEXITCODE -ne 0 -or $redisContainerIds.Count -ne 1) { return $false }
  $redisContainerId = ([string]$redisContainerIds[0]).Trim()
  if ($redisContainerId -notmatch '^[a-f0-9]{12,64}$') { return $false }
  $redisHealth = & docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{end}}' $redisContainerId 2>$null
  return ($LASTEXITCODE -eq 0 -and ([string]$redisHealth).Trim() -eq 'healthy')
}

function Ensure-WvpApiReady {
  try {
    Wait-WvpApiReady
    return
  }
  catch {
    # Docker's automatic restart does not honor Compose dependency health ordering.
    # Compose up preserves an already-running WVP whose Spring startup failed.
    if (-not (Test-VideoRedisHealthy)) { throw }
  }
  Write-Host 'WVP API is unavailable while Redis is healthy. Restarting only WVP once, then checking the API again.'
  Invoke-VideoCompose @('restart', 'polaris-wvp')
  Wait-WvpApiReady
}

switch ($Action) {
  "start" {
    Ensure-VideoIotNetwork
    Invoke-VideoCompose @("config", "--quiet")
    Invoke-VideoCompose @("up", "-d", "--no-build")
    Ensure-WvpApiReady
    Invoke-VideoCompose @("ps")
  }
  "stop" {
    Invoke-VideoCompose @("stop")
  }
  "restart" {
    Ensure-VideoIotNetwork
    Invoke-VideoCompose @("config", "--quiet")
    Invoke-VideoCompose @("up", "-d", "--no-build", "--force-recreate")
    Ensure-WvpApiReady
    Invoke-VideoCompose @("ps")
  }
  "status" {
    Invoke-VideoCompose @("ps")
  }
  "logs" {
    Invoke-VideoCompose @("logs", "--tail", "150")
  }
  "validate" {
    Invoke-VideoCompose @("config", "--quiet")
    Wait-WvpApiReady -Attempts 1
    $response = Invoke-WebRequest -UseBasicParsing -Uri "http://127.0.0.1:18080/" -TimeoutSec 10
    if ($response.StatusCode -ne 200) {
      throw "WVP returned HTTP $($response.StatusCode)."
    }
    Write-Host "WVP web: http://127.0.0.1:18080 (HTTP 200)"
    Write-Host "ZLMediaKit API: http://127.0.0.1:18081"
  }
}
