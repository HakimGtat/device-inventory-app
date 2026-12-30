# Run with: Invoke-Pester .\tests
# Windows answers are faked, so these tests run on any computer.
BeforeAll {
    # Outside Windows this command does not exist, and Pester can only fake a command that does.
    if (-not (Get-Command Get-CimInstance -ErrorAction SilentlyContinue)) {
        function global:Get-CimInstance { param($ClassName, $Filter, $ErrorAction) }
    }
    Import-Module (Join-Path $PSScriptRoot '../DeviceCollector.psm1') -Force
}

Describe 'Get-DeviceReport' {
    BeforeEach {
        Mock -ModuleName DeviceCollector Get-CimInstance {
            switch ($ClassName) {
                'Win32_ComputerSystem' { [pscustomobject]@{ Name = 'PC-1'; Manufacturer = 'Example Maker'; Model = 'Laptop 14'; TotalPhysicalMemory = 17023410176 } }
                'Win32_ComputerSystemProduct' { [pscustomobject]@{ UUID = '11111111-2222-3333-4444-555555555555' } }
                'Win32_BIOS' { [pscustomobject]@{ SerialNumber = ' ABC123 '; ReleaseDate = [datetime]'2026-03-01' } }
                'Win32_OperatingSystem' { [pscustomobject]@{ SystemDrive = 'C:'; Caption = 'Microsoft Windows 11 Pro'; BuildNumber = '26200' } }
                'Win32_Processor' { [pscustomobject]@{ Name = 'Example CPU   ' }, [pscustomobject]@{ Name = 'Second CPU' } }
                'Win32_LogicalDisk' { [pscustomobject]@{ Size = 511101108224; FreeSpace = 53687091199 } }
            }
        }
        Mock -ModuleName DeviceCollector Get-ItemProperty { [pscustomobject]@{ EditionID = 'Professional' } }
    }

    It 'turns the Windows answers into a report' {
        $now = [datetime]::new(2026, 12, 29, 15, 0, 0, [DateTimeKind]::Utc)
        $r = Get-DeviceReport -Now $now
        $r.collectedAt | Should -Be '2026-12-29T15:00:00Z'
        $r.serialNumber | Should -Be 'ABC123'
        $r.memoryGb | Should -Be 16
        $r.diskTotalGb | Should -Be 476
        $r.diskFreeGb | Should -Be 49
        $r.firmwareDate | Should -Be '2026-03-01'
        $r.processor | Should -Be 'Example CPU'
        $r.windowsBuild | Should -Be 26200
    }

    It 'stops instead of sending a half-empty report' {
        Mock -ModuleName DeviceCollector Get-CimInstance { throw 'Access denied' } -ParameterFilter { $ClassName -eq 'Win32_BIOS' }
        { Get-DeviceReport } | Should -Throw 'Access denied'
    }
}

Describe 'Get-DeviceSerial' {
    It 'replaces filler "<Serial>" with the hardware UUID' -TestCases @(
        @{ Serial = '' }, @{ Serial = 'To be filled by O.E.M.' }, @{ Serial = 'default string' }
    ) {
        Get-DeviceSerial -Serial $Serial -Uuid 'ABCD' | Should -Be 'UUID-ABCD'
    }
    It 'stops when nothing identifies the PC' {
        { Get-DeviceSerial -Serial '' -Uuid '00000000-0000-0000-0000-000000000000' } | Should -Throw
    }
}

Describe 'Send-InventoryReport' {
    It 'sends the key and keeps accented letters' {
        $json = '{"a":"' + [char]0xC9 + '"}'
        Mock -ModuleName DeviceCollector Invoke-RestMethod {}
        Send-InventoryReport -Kind device-reports -Json $json -ServerUrl 'http://localhost:8080/' -ApiKey 'k'
        Should -Invoke -ModuleName DeviceCollector Invoke-RestMethod -Times 1 -Exactly -ParameterFilter {
            $Uri -eq 'http://localhost:8080/api/device-reports' -and $Headers['X-Api-Key'] -eq 'k' -and
            [Text.Encoding]::UTF8.GetString($Body) -eq $json
        }
    }
}
