param([int]$ApiPort = 5213, [int]$UiPort = 4201)

$ErrorActionPreference = 'Stop'
$uiRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$backendRoot = (Resolve-Path (Join-Path $uiRoot '../NorthStarRebuilt')).Path
$hostRoot = Join-Path $backendRoot 'NorthStarRebuilt'
$hostProject = Join-Path $hostRoot 'NorthStarRebuilt.csproj'
$hostDll = Join-Path $hostRoot 'bin/Debug/net10.0/NorthStarRebuilt.dll'
$databaseName = 'NorthStarUiTests_' + [guid]::NewGuid().ToString('N')
$apiProcess = $null
$uiProcess = $null
$ownsDatabase = $false
$masterConnection = $null
$originalLocation = Get-Location
$environmentKeys = @('ConnectionStrings__Catalog', 'ASPNETCORE_ENVIRONMENT', 'API_TARGET', 'UI_PORT', 'E2E_ALLOW_WRITES', 'E2E_UI_URL', 'E2E_API_URL')
$originalEnvironment = @{}
foreach ($key in $environmentKeys) { $originalEnvironment[$key] = [Environment]::GetEnvironmentVariable($key, 'Process') }
$logs = Join-Path ([IO.Path]::GetTempPath()) $databaseName
$null = New-Item -ItemType Directory -Path $logs

function Wait-Http([string]$Url, [Diagnostics.Process]$Process) {
    $deadline = [DateTime]::UtcNow.AddSeconds(40)
    while ([DateTime]::UtcNow -lt $deadline) {
        if ($Process.HasExited) { throw "Server exited before readiness. Logs: $logs" }
        try { $response = Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 2; if ($response.StatusCode -eq 200) { return } } catch { }
        Start-Sleep -Milliseconds 200
    }
    throw "Server did not become ready at $Url. Logs: $logs"
}

try {
    foreach ($port in @($ApiPort, $UiPort)) {
        if (Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue) { throw "Port $port is in use. Choose unused -ApiPort and -UiPort values." }
    }
    $template = $env:ConnectionStrings__Catalog
    if ([string]::IsNullOrWhiteSpace($template)) {
        $config = Get-Content -LiteralPath (Join-Path $hostRoot 'appsettings.Development.json') -Raw -Encoding UTF8 | ConvertFrom-Json
        $template = $config.ConnectionStrings.Catalog
    }
    if ([string]::IsNullOrWhiteSpace($template)) { throw 'Set ConnectionStrings__Catalog to a SQL Server connection that can create an isolated test database.' }
    $settings = New-Object System.Data.SqlClient.SqlConnectionStringBuilder($template)
    if (-not [string]::IsNullOrEmpty($settings['AttachDbFilename'])) { throw 'Test connections cannot use AttachDbFilename.' }
    $settings['Initial Catalog'] = 'master'
    $masterConnection = New-Object System.Data.SqlClient.SqlConnection($settings.ConnectionString)
    $masterConnection.Open()
    $command = $masterConnection.CreateCommand()
    $command.CommandText = "CREATE DATABASE [$databaseName]"
    $command.CommandTimeout = 120
    $null = $command.ExecuteNonQuery()
    $ownsDatabase = $true
    $settings['Initial Catalog'] = $databaseName
    $env:ConnectionStrings__Catalog = $settings.ConnectionString
    $env:ASPNETCORE_ENVIRONMENT = 'Development'
    Write-Output "Isolated database: $databaseName"

    Set-Location -LiteralPath $uiRoot
    & node 'node_modules/@angular/cli/bin/ng.js' build
    if ($LASTEXITCODE -ne 0) { throw 'Frontend production build failed.' }
    & dotnet build $hostProject --nologo
    if ($LASTEXITCODE -ne 0) { throw 'Backend build failed. Stop any process locking the host output before retrying.' }
    Set-Location -LiteralPath $hostRoot
    & dotnet $hostDll --initialize-catalog *> (Join-Path $logs 'migrations.log')
    if ($LASTEXITCODE -ne 0) { throw 'Isolated test database migration failed.' }
    Write-Output 'Applied catalog migrations to the isolated database.'

    $apiUrl = "http://localhost:$ApiPort"
    $apiProcess = Start-Process -FilePath (Get-Command dotnet).Source -ArgumentList @(('"' + $hostDll + '"'), '--urls', $apiUrl) -WorkingDirectory $hostRoot -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $logs 'api.log') -RedirectStandardError (Join-Path $logs 'api-error.log')
    Wait-Http "$apiUrl/health/ready" $apiProcess
    $env:API_TARGET = $apiUrl
    $env:UI_PORT = [string]$UiPort
    $env:E2E_UI_URL = "http://127.0.0.1:$UiPort"
    $env:E2E_API_URL = "$apiUrl/api/catalog"
    $env:E2E_ALLOW_WRITES = '1'
    $previewScript = Join-Path $PSScriptRoot 'serve-built.mjs'
    $uiProcess = Start-Process -FilePath (Get-Command node).Source -ArgumentList ('"' + $previewScript + '"') -WorkingDirectory $uiRoot -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $logs 'ui.log') -RedirectStandardError (Join-Path $logs 'ui-error.log')
    Wait-Http $env:E2E_UI_URL $uiProcess
    Set-Location -LiteralPath $uiRoot
    & node 'node_modules/@playwright/test/cli.js' test
    if ($LASTEXITCODE -ne 0) { throw 'Browser tests failed. See playwright-report and test-results.' }
}
finally {
    if ($uiProcess -and -not $uiProcess.HasExited) { Stop-Process -Id $uiProcess.Id -Force }
    if ($apiProcess -and -not $apiProcess.HasExited) { Stop-Process -Id $apiProcess.Id -Force }
    if ($ownsDatabase) {
        if ($databaseName -notmatch '^NorthStarUiTests_[a-f0-9]{32}$' -or $settings['Initial Catalog'] -ne $databaseName) { throw 'Refusing to remove a database not owned by this run.' }
        $command = $masterConnection.CreateCommand()
        $command.CommandTimeout = 120
        $command.CommandText = "ALTER DATABASE [$databaseName] SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE [$databaseName]"
        $null = $command.ExecuteNonQuery()
        Write-Output "Removed isolated database: $databaseName"
    }
    if ($masterConnection) { $masterConnection.Dispose() }
    foreach ($key in $environmentKeys) { [Environment]::SetEnvironmentVariable($key, $originalEnvironment[$key], 'Process') }
    Set-Location -LiteralPath $originalLocation.Path
    Write-Output "Server logs retained in $logs"
}
