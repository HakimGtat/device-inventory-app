# Device inventory

A web app that lists a team's computers and shows which ones need attention, and why.

![The device list with made-up computers](docs/device-list.png)

| | |
| --- | --- |
| **Built with** | Java 21, Spring Boot, Angular, PowerShell, SQL |
| **Flags** | Expired Windows support, failed or missing security checks, low disk space, devices that stopped reporting, old firmware |
| **Tested** | Automated tests for the Java, Angular and PowerShell parts |
| **Works with** | [Windows baseline checker](https://github.com/HakimGtat/windows-baseline-checker), which supplies the security results |

This is a personal learning project. All sample devices are made up.

## How it works

    Windows PC --(PowerShell, JSON)--> Java back end --(SQL)--> database
                                             |
                                             +--(JSON)--> Angular pages in the browser

## Run it on Windows

You need [Java 21](https://adoptium.net/temurin/releases/?version=21) and [Node.js 24](https://nodejs.org).

1. Open PowerShell in this folder and build the pages, then the back end:

   ```powershell
   Set-ExecutionPolicy -Scope Process RemoteSigned
   Get-ChildItem collector -Recurse -Include *.ps1, *.psm1 | Unblock-File
   cd frontend; npm ci; npm run build
   cd ..\backend; .\mvnw.cmd package
   ```

2. Choose a key of at least 16 characters and start the app. Leave this window open.

   ```powershell
   $env:INVENTORY_API_KEY = Read-Host 'Key'
   java -jar target\device-inventory-1.0.0.jar
   ```

3. In a second PowerShell window in this folder, enter the same key and add the sample devices:

   ```powershell
   Set-ExecutionPolicy -Scope Process RemoteSigned
   $env:INVENTORY_API_KEY = Read-Host 'Key'
   .\collector\Send-SampleDevices.ps1
   ```

4. Open http://localhost:8080.

To add your own PC, look at what would be sent, then send it:

```powershell
.\collector\Send-DeviceReport.ps1 -ShowOnly
.\collector\Send-DeviceReport.ps1 -BaselineReport C:\path\to\baseline-report.json
```

To start over, stop the app and delete `backend\data`. Do not publish that folder: it lists your PC's weak spots.

## Test it

```powershell
cd backend; .\mvnw.cmd test        # Java: rules, database and web addresses
cd frontend; npm test              # Angular: the two pages
Invoke-Pester .\collector\tests    # PowerShell: needs Pester 5 or later
```

## Where things are

| Folder | What it does |
| --- | --- |
| `collector` | PowerShell that reads a PC and sends a report |
| `backend/src/main/java/inventory` | `DeviceController` web addresses, `DeviceRules` what needs attention, `DeviceRepository` SQL, `ApiKeyFilter` the key |
| `backend/src/main/resources/db/migration` | The database tables and the Windows support dates |
| `frontend/src/app` | `device-list` and `device-details` pages, `device-picture` shows a computer, `device-api` calls the back end |
| `frontend/art` | A Python script that models the computers in Blender and renders their pictures. Only needed to change them |

## Known limits

- The app listens on this computer only, because the pages have no login. Collecting from other PCs would need
  HTTPS, a login and a key per device.
- The baseline checker identifies a PC by name. If two devices share a name, the app refuses the report.
- Firmware date is when the firmware was released, not when the PC was bought.
- Windows support dates were checked against Microsoft's pages on 2026-12-29:
  [Windows 11 Home and Pro](https://learn.microsoft.com/en-us/lifecycle/products/windows-11-home-and-pro),
  [Windows 11 Enterprise and Education](https://learn.microsoft.com/en-us/lifecycle/products/windows-11-enterprise-and-education) and
  [Windows 10](https://learn.microsoft.com/en-us/lifecycle/announcements/windows-10-22h2-end-of-support-update).
  They leave out LTSC editions and paid Windows 10 updates. New versions need a new file in `db/migration`.
- The 30-day, 180-day, 10 percent and 3-year limits are this project's choices.
