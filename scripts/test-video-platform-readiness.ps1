$ErrorActionPreference = 'Stop'
$managerPath = Join-Path $PSScriptRoot '../video-platform/manage-video-platform.ps1'
$parseErrors = $null
$managerAst = [System.Management.Automation.Language.Parser]::ParseFile($managerPath, [ref]$null, [ref]$parseErrors)
if ($parseErrors.Count -gt 0) { throw 'Video manager has syntax errors.' }
# Load the actual readiness functions without running Compose or reading local configuration.
foreach ($functionName in @('Test-WvpApiReady', 'Wait-WvpApiReady')) {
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
