# DeviceCollector.psm1
# Step 1: Get-DeviceReport reads this PC's hardware and Windows details. It never changes them.
# Step 2: Send-InventoryReport posts a report to the inventory app.
# Works in Windows PowerShell 5.1 and PowerShell 7.

Set-StrictMode -Version 2.0

function ConvertTo-UtcText {
    param([Parameter(Mandatory)][datetime]$Time)
    $Time.ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ", [cultureinfo]::InvariantCulture)
}

function Get-DeviceSerial {
    # Some home-built PCs and virtual machines have a filler serial number. Many of them share the
    # same filler, so they would overwrite each other. Their hardware UUID is used instead.
    param([string]$Serial, [string]$Uuid)
    $filler = '', '0', 'None', 'Default string', 'To be filled by O.E.M.', 'System Serial Number', 'Not Specified'
    $clean = "$Serial".Trim()
    if ($filler -notcontains $clean) { return $clean }
    $badUuids = '', '00000000-0000-0000-0000-000000000000', 'FFFFFFFF-FFFF-FFFF-FFFF-FFFFFFFFFFFF'
    if ($badUuids -contains "$Uuid".Trim()) { throw 'This PC has no usable serial number or hardware UUID.' }
    "UUID-$("$Uuid".Trim())"
}

function Get-DeviceReport {
    [CmdletBinding()]
    param([datetime]$Now = (Get-Date))

    # Stop on any failed read. A half-empty report would overwrite good data in the inventory.
    $system = Get-CimInstance Win32_ComputerSystem -ErrorAction Stop
    $product = Get-CimInstance Win32_ComputerSystemProduct -ErrorAction Stop
    $bios = Get-CimInstance Win32_BIOS -ErrorAction Stop
    $windows = Get-CimInstance Win32_OperatingSystem -ErrorAction Stop
    $processor = @(Get-CimInstance Win32_Processor -ErrorAction Stop)[0]
    $disk = Get-CimInstance Win32_LogicalDisk -Filter "DeviceID='$($windows.SystemDrive)'" -ErrorAction Stop
    $version = Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion' -ErrorAction Stop

    $firmwareDate = $null
    if ($bios.ReleaseDate) {
        $firmwareDate = $bios.ReleaseDate.ToString('yyyy-MM-dd', [cultureinfo]::InvariantCulture)
    }

    [pscustomobject]@{
        schemaVersion  = 1
        collectedAt    = ConvertTo-UtcText $Now
        serialNumber   = Get-DeviceSerial -Serial $bios.SerialNumber -Uuid $product.UUID
        computerName   = $system.Name
        manufacturer   = $system.Manufacturer
        model          = $system.Model
        processor      = "$($processor.Name)".Trim()
        memoryGb       = [int][math]::Round($system.TotalPhysicalMemory / 1GB)
        diskTotalGb    = [int][math]::Floor($disk.Size / 1GB)
        diskFreeGb     = [int][math]::Floor($disk.FreeSpace / 1GB)
        firmwareDate   = $firmwareDate
        windowsName    = $windows.Caption
        windowsEdition = $version.EditionID
        windowsBuild   = [int]$windows.BuildNumber
    }
}

function Send-InventoryReport {
    [CmdletBinding()]
    param(
        [Parameter(Mandatory)][ValidateSet('device-reports', 'baseline-reports')][string]$Kind,
        [Parameter(Mandatory)][string]$Json,
        [Parameter(Mandatory)][string]$ServerUrl,
        [Parameter(Mandatory)][string]$ApiKey
    )
    $request = @{
        Method      = 'Post'
        Uri         = "$($ServerUrl.TrimEnd('/'))/api/$Kind"
        Headers     = @{ 'X-Api-Key' = $ApiKey }
        ContentType = 'application/json; charset=utf-8'
        # Send bytes: Windows PowerShell 5.1 can damage accented letters when given text.
        Body        = [Text.Encoding]::UTF8.GetBytes($Json)
        ErrorAction = 'Stop'
    }
    Invoke-RestMethod @request | Out-Null
}

Export-ModuleMember -Function Get-DeviceReport, Get-DeviceSerial, Send-InventoryReport, ConvertTo-UtcText
