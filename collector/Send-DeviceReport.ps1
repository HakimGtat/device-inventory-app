<#
.SYNOPSIS
Sends this PC's hardware and Windows details to the device inventory app.
.DESCRIPTION
Reads settings only. The key comes from the INVENTORY_API_KEY environment variable, so it is never
saved in a script or shown in the command history.
.PARAMETER BaselineReport
Optional path to a JSON report from the Windows baseline checker, sent after the device details.
.PARAMETER ShowOnly
Prints the report and sends nothing.
.EXAMPLE
.\Send-DeviceReport.ps1 -ShowOnly
.EXAMPLE
.\Send-DeviceReport.ps1 -BaselineReport ..\reports\baseline-20261229-100000.json
#>
#Requires -Version 5.1
[CmdletBinding()]
param(
    [string]$ServerUrl = 'http://localhost:8080',
    [string]$BaselineReport,
    [switch]$ShowOnly
)
$ErrorActionPreference = 'Stop'
if ($env:OS -ne 'Windows_NT') { throw 'This collector reads Windows settings, so it must run on Windows.' }
Import-Module (Join-Path $PSScriptRoot 'DeviceCollector.psm1') -Force

$json = Get-DeviceReport | ConvertTo-Json
if ($ShowOnly) { return $json }
if (-not $env:INVENTORY_API_KEY) { throw 'Set INVENTORY_API_KEY to the key the inventory app was started with.' }

$target = @{ ServerUrl = $ServerUrl; ApiKey = $env:INVENTORY_API_KEY }
Send-InventoryReport -Kind device-reports -Json $json @target
Write-Host 'Device details sent.'
if ($BaselineReport) {
    Send-InventoryReport -Kind baseline-reports -Json (Get-Content $BaselineReport -Raw -Encoding UTF8) @target
    Write-Host 'Baseline report sent.'
}
