<#
.SYNOPSIS
Fills the inventory with made-up computers, so the app can be tried without real ones.
.DESCRIPTION
Dates count back from today, so the samples always show the same mix of problems.
#>
#Requires -Version 5.1
[CmdletBinding()]
param([string]$ServerUrl = 'http://localhost:8080')
$ErrorActionPreference = 'Stop'
if (-not $env:INVENTORY_API_KEY) { throw 'Set INVENTORY_API_KEY to the key the inventory app was started with.' }
Import-Module (Join-Path $PSScriptRoot 'DeviceCollector.psm1') -Force
$target = @{ ServerUrl = $ServerUrl; ApiKey = $env:INVENTORY_API_KEY }
$now = Get-Date

# The 12 checks of the Windows baseline checker: id, title, requirement.
$checks = @(
    @('BL-01', 'System drive is encrypted', '1.4'),
    @('BL-02', 'Firewall is on for every network type', '1.7.2'),
    @('BL-03', 'Antivirus scans in real time', '1.7.3'),
    @('BL-04', 'Antivirus definitions are current', '1.7.3.3'),
    @('BL-05', 'Antivirus is protected from tampering', '1.8'),
    @('BL-06', 'Windows version still gets updates', '2.1'),
    @('BL-07', 'Old SMB 1 file sharing is off', '2.2.1'),
    @('BL-08', 'Built-in accounts are disabled', '2.2.2'),
    @('BL-09', 'AutoPlay is off for all drives', '2.5'),
    @('BL-10', 'Secure Boot is on', '2.2 (ITSM.10.090)'),
    @('BL-11', 'TPM 2.0 security chip is ready', '2.2 (ITSM.10.090)'),
    @('BL-12', 'Windows was updated recently', '3.2')
)

# Name, model, memory, disk size, disk free, firmware age (months), edition, build, last seen (days ago),
# failed checks, unknown checks. A dash means the baseline checker never ran there.
$samples = @'
OTT-LT-001,Laptop 14,16,476,301,5,Enterprise,26300,0,,
OTT-LT-002,Laptop 14,16,476,212,5,Enterprise,26200,1,,
OTT-LT-003,Laptop 14,16,476,31,8,Enterprise,26200,0,BL-09,
OTT-LT-004,Laptop 15,32,953,640,11,Enterprise,26200,2,,BL-01
OTT-DT-010,Desktop Mini,16,476,188,20,Enterprise,26100,1,BL-02;BL-09,
OTT-DT-011,Desktop Mini,8,237,64,44,Enterprise,22631,3,BL-06;BL-09;BL-12,
TOR-LT-020,Laptop 14,16,476,355,6,Enterprise,26300,0,,
TOR-LT-021,Laptop 13,8,237,18,52,Professional,19045,47,BL-05;BL-06;BL-11;BL-12,BL-01
TOR-LT-022,Laptop 15,32,953,702,9,Enterprise,26200,1,-,
TOR-DT-030,Desktop Tower,32,953,511,15,Professional,26100,4,BL-06,
VAN-LT-040,Laptop 14,16,476,267,7,Enterprise,28000,0,,
VAN-LT-041,Laptop 13,8,237,97,39,Enterprise,26100,63,BL-04;BL-12,
VAN-DT-050,Desktop Mini,16,476,295,14,Enterprise,26200,2,BL-08,
VAN-DT-051,Desktop Tower,64,1907,1240,3,Enterprise,99999,0,-,
'@ -split '\r?\n' | Where-Object { $_ }

foreach ($line in $samples) {
    $name, $model, $memory, $disk, $free, $age, $edition, $build, $seen, $failed, $unknown = $line -split ','
    $seenAt = $now.AddDays(-[int]$seen).AddMinutes(-5)
    $windows = if ([int]$build -lt 22000) { 'Windows 10' } else { 'Windows 11' }
    $device = [pscustomobject]@{
        schemaVersion  = 1
        collectedAt    = ConvertTo-UtcText $seenAt
        serialNumber   = "SAMPLE-$name"
        computerName   = $name
        manufacturer   = 'Example Maker'
        model          = $model
        processor      = 'Example CPU 8-core'
        memoryGb       = [int]$memory
        diskTotalGb    = [int]$disk
        diskFreeGb     = [int]$free
        firmwareDate   = $now.AddMonths(-[int]$age).ToString('yyyy-MM-dd', [cultureinfo]::InvariantCulture)
        windowsName    = "Microsoft $windows"
        windowsEdition = $edition
        windowsBuild   = [int]$build
    }
    Send-InventoryReport -Kind device-reports -Json ($device | ConvertTo-Json) @target
    if ($failed -eq '-') { continue }

    $results = foreach ($check in $checks) {
        $result = 'pass'; $found = 'Sample value: meets the rule'
        if (($failed -split ';') -contains $check[0]) { $result = 'fail'; $found = 'Sample value: does not meet the rule' }
        if (($unknown -split ';') -contains $check[0]) { $result = 'unknown'; $found = 'Could not read: Access denied' }
        [pscustomobject]@{ id = $check[0]; title = $check[1]; result = $result; requirement = $check[2]; found = $found }
    }
    $baseline = [pscustomobject]@{
        schemaVersion = 1; computerName = $name; checkedAt = ConvertTo-UtcText $seenAt; checks = @($results)
    }
    Send-InventoryReport -Kind baseline-reports -Json ($baseline | ConvertTo-Json -Depth 4) @target
}
Write-Host "Sent $($samples.Count) made-up devices."
