param([switch]$CheckOnly)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$folder = Join-Path $env:LOCALAPPDATA 'BudgetPlaid'
$port = if ($CheckOnly -and $env:BUDGET_TEST_PORT) { [int]$env:BUDGET_TEST_PORT } else { 4287 }
$origin = "http://127.0.0.1:$port"

function Get-BudgetInstance {
    try { $client.GetStringAsync("$origin/instance").GetAwaiter().GetResult() }
    catch { return $null }
}

try {
    Add-Type -AssemblyName System.Security
    Add-Type -AssemblyName System.Net.Http
    $handler = [Net.Http.HttpClientHandler]::new()
    $handler.UseProxy = $false
    $handler.AllowAutoRedirect = $false
    $client = [Net.Http.HttpClient]::new($handler)
    $client.Timeout = [TimeSpan]::FromSeconds(3)
    if (!(Test-Path -LiteralPath "$folder\config.bin")) {
        throw 'Configurez Plaid une fois avec npm run plaid:config.'
    }
    if (!(Test-Path -LiteralPath "$root\dist\budget\browser\index.html")) {
        $build = Start-Process -FilePath (Get-Command npm.cmd).Source -ArgumentList 'run build' -WorkingDirectory $root -WindowStyle Hidden -Wait -PassThru
        if ($build.ExitCode -ne 0) { throw 'Compilation de Budget impossible.' }
    }
    $instance = Get-BudgetInstance
    $launchArgs = 'local/server.mjs --desktop'
    if ($instance -and $instance -match '^[a-f0-9-]{36}$') {
        $features = $client.GetStringAsync("$origin/budget-config.json").GetAwaiter().GetResult() | ConvertFrom-Json
        if ($features.local -and !$features.budgetShare) {
            # Upgrade older servers without discarding edits in open tabs.
            $bytes = [IO.File]::ReadAllBytes("$folder\session-$port.bin")
            $json = [Security.Cryptography.ProtectedData]::Unprotect($bytes,$null,'CurrentUser')
            $old = [Text.Encoding]::UTF8.GetString($json) | ConvertFrom-Json
            if ($old.instance -cne $instance) { throw 'Session Budget non reconnue.' }
            $request = [Net.Http.HttpRequestMessage]::new([Net.Http.HttpMethod]::Post,"$origin/api/quit")
            $request.Headers.Add('Origin',$origin)
            $request.Headers.Authorization = [Net.Http.Headers.AuthenticationHeaderValue]::new('Bearer',$old.session)
            $request.Content = [Net.Http.StringContent]::new('{}')
            $result = $client.SendAsync($request).GetAwaiter().GetResult()
            if ([int]$result.StatusCode -ne 204) { throw 'Budget est occupe. Reessayez apres la synchronisation.' }
            $launchArgs += " --resume=$instance"
            $instance = $null
        }
    }
    if (!$instance) {
        $node = (Get-Command node.exe).Source
        $server = Start-Process -FilePath $node -ArgumentList $launchArgs -WorkingDirectory $root -WindowStyle Hidden -PassThru
        for ($i=0; $i -lt 60; $i++) {
            Start-Sleep -Milliseconds 250
            $instance = Get-BudgetInstance
            if ($instance) { break }
            if ($server.HasExited -and $i -gt 5) { break }
        }
    }
    if (!$instance) { throw "Impossible de lancer Budget. Verifiez que le port $port est libre et fermez tout ancien serveur Budget." }
    $bytes = [IO.File]::ReadAllBytes("$folder\session-$port.bin")
    $json = [Security.Cryptography.ProtectedData]::Unprotect($bytes,$null,'CurrentUser')
    $current = [Text.Encoding]::UTF8.GetString($json) | ConvertFrom-Json
    if ($current.instance -cne $instance -or $current.session -notmatch '^[a-f0-9-]{36}$') {
        throw 'Session Budget non reconnue. Fermez le serveur et relancez le raccourci.'
    }
    if ($CheckOnly) {
        $client.DefaultRequestHeaders.Add('Origin',$origin)
        $client.DefaultRequestHeaders.Authorization = [Net.Http.Headers.AuthenticationHeaderValue]::new('Bearer',$current.session)
        $response = $client.PostAsync("$origin/api/status",[Net.Http.StringContent]::new('{}')).GetAwaiter().GetResult()
        if (!$response.IsSuccessStatusCode) { throw 'Acces impossible' }
        Write-Output 'Session Budget valide'
    } else {
        Start-Process -FilePath "$origin/#session=$($current.session)"
    }
} catch {
    if ($CheckOnly) { throw }
    Add-Type -AssemblyName System.Windows.Forms
    [void][Windows.Forms.MessageBox]::Show($_.Exception.Message,'Budget')
    exit 1
} finally {
    if ($client) { $client.Dispose() }
}
