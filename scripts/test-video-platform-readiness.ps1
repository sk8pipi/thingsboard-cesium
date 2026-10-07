$ErrorActionPreference = 'Stop'
$managerPath = Join-Path $PSScriptRoot '../video-platform/manage-video-platform.ps1'
$parseErrors = $null
$managerAst = [System.Management.Automation.Language.Parser]::ParseFile($managerPath, [ref]$null, [ref]$parseErrors)
if ($parseErrors.Count -gt 0) { throw 'Video manager has syntax errors.' }
# Load the actual readiness functions without running Compose or reading local configuration.
foreach ($functionName in @('Test-WvpApiReady', 'Wait-WvpApiReady', 'Test-VideoRedisHealthy', 'Ensure-WvpApiReady')) {
    $definition = $managerAst.Find({ param($node)
        $node -is [System.Management.Automation.Language.FunctionDefinitionAst] -and $node.Name -eq $functionName
    }, $true)
    if ($null -eq $definition) { throw "Missing function: $functionName" }
    . ([scriptblock]::Create($definition.Extent.Text))
}

Add-Type -TypeDefinition @'
public class VideoProbeTestResponse : System.Net.WebResponse {
    public System.Net.HttpStatusCode StatusCode { get; set; }
    private System.Net.WebHeaderCollection headers = new System.Net.WebHeaderCollection();
    public override System.Net.WebHeaderCollection Headers { get { return headers; } }
}
'@

$script:probeMode = 'ready'
$script:probeCalls = 0
function Invoke-WebRequest {
    param($Uri, $TimeoutSec, $ErrorAction, [switch]$UseBasicParsing)
    $script:probeCalls++
    if ($Uri -ne 'http://127.0.0.1:18080/api/proxy/list?page=1&count=1') { throw 'Unexpected probe target.' }
    if ($script:probeMode -eq 'refused' -or ($script:probeMode -eq 'delayed' -and $script:probeCalls -lt 3)) {
        throw [System.Net.WebException]::new('private-error-sentinel')
    }
    if ($script:probeMode -eq 'homepage') {
        return [pscustomobject]@{ StatusCode = 200; Headers = @{ 'Content-Type' = 'text/html' } }
    }
    $response = [VideoProbeTestResponse]::new()
    $response.StatusCode = [System.Net.HttpStatusCode]::Unauthorized
    $response.Headers['Content-Type'] = 'application/json;charset=UTF-8'
    if ($script:probeMode -eq 'missing') { $response.StatusCode = [System.Net.HttpStatusCode]::NotFound }
    if ($script:probeMode -eq 'html') { $response.Headers['Content-Type'] = 'text/html' }
    throw [System.Net.WebException]::new('private-error-sentinel', $null, [System.Net.WebExceptionStatus]::ProtocolError, $response)
}

foreach ($mode in @('ready', 'refused', 'homepage', 'missing', 'html')) {
    $script:probeMode = $mode
    $actual = Test-WvpApiReady
    if ($actual -ne ($mode -eq 'ready')) { throw "Unexpected readiness for $mode" }
}
$script:probeMode = 'delayed'
$script:probeCalls = 0
Wait-WvpApiReady -Attempts 3 -IntervalSeconds 0
if ($script:probeCalls -ne 3) { throw 'Readiness did not retry until the API was ready.' }
$script:probeMode = 'refused'
$script:probeCalls = 0
$failed = $false
try { Wait-WvpApiReady -Attempts 2 -IntervalSeconds 0 }
catch {
    $failed = $true
    if ($_.Exception.Message -notlike 'WVP API is not ready.*' -or $_.Exception.Message -like '*private-error-sentinel*') {
        throw 'Readiness failure must have a fixed safe message.'
    }
}
if (-not $failed -or $script:probeCalls -ne 2) { throw 'Readiness deadline was not enforced.' }
Write-Host 'Video API readiness tests passed (HTTP 401, refused, HTML, 404, retry and deadline).'

# Read only the health projection, never container environment or configuration.
$script:composeArguments = @('compose', '--env-file', 'unused-by-mock')
$script:dockerHealth = 'healthy'
$script:dockerFail = $false
function docker {
    $global:LASTEXITCODE = 0
    if ($script:dockerFail) { $global:LASTEXITCODE = 1; return }
    if ($args -contains 'ps') { return ('a' * 64) }
    if ($args -contains 'inspect' -and $args -contains '{{if .State.Health}}{{.State.Health.Status}}{{end}}') {
        return $script:dockerHealth
    }
    throw 'Unexpected Docker health operation.'
}
if (-not (Test-VideoRedisHealthy)) { throw 'Healthy Redis was not recognized.' }
foreach ($health in @('starting', 'unhealthy', '')) {
    $script:dockerHealth = $health
    if (Test-VideoRedisHealthy) { throw 'Redis must be healthy before restarting WVP.' }
}
$script:dockerFail = $true
if (Test-VideoRedisHealthy) { throw 'Docker failure must not permit a restart.' }
$script:dockerFail = $false
$script:dockerHealth = 'healthy'

$script:waitCalls = 0
$script:waitMode = 'ready'
$script:restartCalls = @()
function Wait-WvpApiReady {
    $script:waitCalls++
    if ($script:waitMode -eq 'failed' -or ($script:waitMode -eq 'recover' -and $script:waitCalls -eq 1)) {
        throw 'WVP API is not ready. Test startup failure.'
    }
}
function Invoke-VideoCompose {
    param([string[]]$Arguments)
    $script:restartCalls += ($Arguments -join ' ')
}
Ensure-WvpApiReady
if ($script:waitCalls -ne 1 -or $script:restartCalls.Count -ne 0) { throw 'Ready WVP must not restart.' }
$script:waitCalls = 0
$script:waitMode = 'recover'
Ensure-WvpApiReady
if ($script:waitCalls -ne 2 -or $script:restartCalls.Count -ne 1 -or $script:restartCalls[0] -ne 'restart polaris-wvp') {
    throw 'Startup recovery must restart only WVP once and verify it again.'
}
$script:waitCalls = 0
$script:restartCalls = @()
$script:waitMode = 'failed'
$failed = $false
try { Ensure-WvpApiReady } catch { $failed = $true }
if (-not $failed -or $script:waitCalls -ne 2 -or $script:restartCalls.Count -ne 1) {
    throw 'Persistent WVP failure must stop after one recovery attempt.'
}
$script:waitCalls = 0
$script:restartCalls = @()
$script:dockerHealth = 'starting'
$failed = $false
try { Ensure-WvpApiReady } catch { $failed = $true }
if (-not $failed -or $script:waitCalls -ne 1 -or $script:restartCalls.Count -ne 0) {
    throw 'Unready Redis must not cause WVP restart.'
}
Write-Host 'WVP startup recovery tests passed (healthy guard, ready no-op, single restart and persistent failure).'
