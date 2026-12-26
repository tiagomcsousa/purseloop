<#
.SYNOPSIS
Starts or restarts the backend and frontend, each in its own window.

.EXAMPLE
.\dev.ps1
Starts both, or restarts them if they already run.

.EXAMPLE
.\dev.ps1 backend
Only the backend. "frontend" works the same way.

.EXAMPLE
.\dev.ps1 -Stop
Stops both. The Docker containers keep running.
#>
param(
    [ValidateSet('all', 'backend', 'frontend')]
    [string]$Target = 'all',
    [switch]$Stop
)

$ErrorActionPreference = 'Stop'

$apps = @(@(
    @{ Name = 'backend'; Port = 8080; Command = '.\gradlew.bat bootRun' }
    @{ Name = 'frontend'; Port = 4200; Command = 'npm start' }
) | Where-Object { $Target -in 'all', $_.Name })

function Get-PortOwner($port) {
    Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue |
        Select-Object -ExpandProperty OwningProcess -Unique |
        ForEach-Object { Get-CimInstance Win32_Process -Filter "ProcessId=$_" }
}

function Stop-Tree($process) {
    cmd /c "taskkill /PID $($process.ProcessId) /T /F >nul 2>&1 & exit 0"
}

function Stop-App($app) {
    # The port may belong to another project, so only stop what runs from this repository.
    $owners = @(Get-PortOwner $app.Port)
    foreach ($owner in $owners) {
        if (-not "$($owner.CommandLine)".ToLower().Contains("$PSScriptRoot\".ToLower())) {
            throw "Port $($app.Port) is used by $($owner.Name) (PID $($owner.ProcessId)), which is not the Purseloop $($app.Name). Stop it first."
        }
    }

    $windows = @(Get-CimInstance Win32_Process -Filter "Name='cmd.exe'" |
            Where-Object { "$($_.CommandLine)".Contains("title Purseloop $($app.Name)&&") })
    if (-not $owners -and -not $windows) { return }

    Write-Host "Stopping the $($app.Name)..."
    # The windows do not contain the backend itself: it is a child of the Gradle daemon.
    $windows + $owners | ForEach-Object { Stop-Tree $_ }

    $deadline = (Get-Date).AddSeconds(15)
    while (Get-PortOwner $app.Port) {
        if ((Get-Date) -gt $deadline) { throw "The $($app.Name) did not stop." }
        Start-Sleep -Milliseconds 300
    }
}

if (-not $Stop -and $apps.Name -contains 'backend') {
    cmd /c 'docker version >nul 2>&1'
    if ($LASTEXITCODE -ne 0) { throw 'Docker is not running. Start Docker Desktop first.' }
}

foreach ($app in $apps) { Stop-App $app }
if ($Stop) { return }

foreach ($app in $apps) {
    Write-Host "Starting the $($app.Name)..."
    Start-Process cmd.exe -WorkingDirectory (Join-Path $PSScriptRoot $app.Name) `
        -ArgumentList "/k title Purseloop $($app.Name)&& $($app.Command)"
}

foreach ($app in $apps) {
    $deadline = (Get-Date).AddMinutes(3)
    while (-not (Get-PortOwner $app.Port)) {
        if ((Get-Date) -gt $deadline) { throw "The $($app.Name) did not start in 3 minutes. See its window." }
        Start-Sleep -Milliseconds 500
    }
    Write-Host "The $($app.Name) is ready on http://localhost:$($app.Port)"
}
