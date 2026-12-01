<#
  MdmAgent o'rnatuvchisi. Administrator sifatida ishga tushiring:

  powershell -ExecutionPolicy Bypass -File .\install.ps1 `
      -ServerUrl "https://mdm.sizningsaytingiz.uz" `
      -EnrollKey "do'kon kaliti (panel: + Noutbuk qo'shish)" `
      -Contact "Ochish uchun: +998 90 123 45 67"

  Bir bosishli o'rnatuvchi (MdmAgent-Setup_<kalit>.exe) bu skriptni o'zi -FromInstaller bilan chaqiradi:
  server manzili resources\server.json dan, kalit esa .exe fayl nomidan olinadi.
#>
param(
  [string] $ServerUrl = "",
  [string] $EnrollKey = "",
  [string] $Contact = "",
  # electron-builder chiqargan papka (MdmAgent.exe shu yerda bo'ladi)
  [string] $SourceDir = (Join-Path $PSScriptRoot "..\dist\win-unpacked"),
  [switch] $FromInstaller,
  [string] $InstallerName = ""
)

$ErrorActionPreference = "Stop"

# --- Administrator huquqini tekshirish ---
$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole(
  [Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $isAdmin) { throw "Bu skriptni Administrator sifatida ishga tushiring." }

$HomeDir    = Join-Path $env:ProgramData "MdmAgent"
$DataDir    = Join-Path $HomeDir "data"
$BinDir     = Join-Path $HomeDir "bin"
$TaskName   = "MdmAgent"
$UpdaterTask = "MdmAgentUpdater"

if ($FromInstaller) {
  # Fayllarni NSIS allaqachon Program Files ga qo'ygan: ...\MdmAgent\resources\install\install.ps1
  $InstallDir = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
  $serverJson = Join-Path $InstallDir "resources\server.json"
  if (-not $ServerUrl -and (Test-Path $serverJson)) {
    $ServerUrl = ((Get-Content -Raw $serverJson).TrimStart([char]0xFEFF) | ConvertFrom-Json).serverUrl
  }
  if (-not $EnrollKey -and $InstallerName -match '([0-9a-fA-F]{32})') { $EnrollKey = $Matches[1].ToLower() }
} else {
  $InstallDir = Join-Path $env:ProgramFiles "MdmAgent"
}

if (-not $ServerUrl) { throw "Server manzili yo'q (-ServerUrl)." }
if (-not $EnrollKey) { throw "Do'kon kaliti yo'q. Panelda '+ Noutbuk qo'shish' dan oling yoki o'rnatuvchini paneldan qayta yuklab oling (fayl nomida kalit bo'ladi)." }

# SID orqali guruh nomlari (rus/o'zbek Windows'da ham to'g'ri ishlaydi)
$UsersSid  = "*S-1-5-32-545"
$AdminsSid = "*S-1-5-32-544"
$SystemSid = "*S-1-5-18"
$UsersName  = (New-Object Security.Principal.SecurityIdentifier "S-1-5-32-545").Translate([Security.Principal.NTAccount]).Value
$SystemName = (New-Object Security.Principal.SecurityIdentifier "S-1-5-18").Translate([Security.Principal.NTAccount]).Value

Write-Host "1/6 Eski jarayonlar to'xtatilmoqda..."
foreach ($t in @($TaskName, $UpdaterTask)) {
  Get-ScheduledTask -TaskName $t -ErrorAction SilentlyContinue | Stop-ScheduledTask -ErrorAction SilentlyContinue
}
Get-Process -Name "MdmAgent" -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
Start-Sleep -Seconds 1

if (-not $FromInstaller) {
  $SourceDir = (Resolve-Path $SourceDir).Path
  if (-not (Test-Path (Join-Path $SourceDir "MdmAgent.exe"))) {
    throw "MdmAgent.exe topilmadi: $SourceDir. Avval agent papkasida 'npm run build' bajaring."
  }
  Write-Host "2/6 Fayllar nusxalanmoqda: $InstallDir"
  if (Test-Path $InstallDir) { Remove-Item $InstallDir -Recurse -Force }
  New-Item -ItemType Directory -Path $InstallDir -Force | Out-Null
  Copy-Item -Path (Join-Path $SourceDir "*") -Destination $InstallDir -Recurse -Force
} else {
  Write-Host "2/6 Fayllar o'rnatuvchi tomonidan qo'yilgan: $InstallDir"
}

Write-Host "3/6 Sozlamalar yozilmoqda: $HomeDir"
New-Item -ItemType Directory -Path $DataDir -Force | Out-Null
New-Item -ItemType Directory -Path $BinDir -Force | Out-Null
$config = [ordered]@{
  serverUrl = $ServerUrl.TrimEnd("/")
  enrollKey = $EnrollKey
  contact   = $Contact
} | ConvertTo-Json
# BOM'siz UTF-8 (JSON uchun)
[IO.File]::WriteAllText((Join-Path $HomeDir "config.json"), $config, (New-Object Text.UTF8Encoding $false))

# Yangilovchi va o'chiruvchi skriptlar (SYSTEM ishga tushiradi; oddiy foydalanuvchi o'zgartira olmaydi)
$scriptSrc = if ($FromInstaller) { Join-Path $InstallDir "resources\install" } else { $PSScriptRoot }
Copy-Item (Join-Path $scriptSrc "update.ps1") $BinDir -Force
Copy-Item (Join-Path $scriptSrc "uninstall.ps1") $BinDir -Force

# Ruxsatlar: config.json va bin/ ni oddiy foydalanuvchi faqat o'qiy oladi, data/ ga yoza oladi
icacls $HomeDir /inheritance:r /grant:r "${SystemSid}:(OI)(CI)F" "${AdminsSid}:(OI)(CI)F" "${UsersSid}:(OI)(CI)RX" | Out-Null
icacls $DataDir /grant "${UsersSid}:(OI)(CI)M" | Out-Null

Write-Host "4/6 Agent avtomatik ishga tushishi sozlanmoqda..."
$exe = Join-Path $InstallDir "MdmAgent.exe"
$action = New-ScheduledTaskAction -Execute $exe
# Kirishda ishga tushadi + har daqiqada tekshiradi (agar kimdir jarayonni o'ldirsa, qayta ishga tushadi)
$triggerLogon  = New-ScheduledTaskTrigger -AtLogOn
$triggerRepeat = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) -RepetitionInterval (New-TimeSpan -Minutes 1)
$principal = New-ScheduledTaskPrincipal -GroupId $UsersName -RunLevel Limited
$settings = New-ScheduledTaskSettingsSet `
  -MultipleInstances IgnoreNew `
  -AllowStartIfOnBatteries `
  -DontStopIfGoingOnBatteries `
  -StartWhenAvailable `
  -ExecutionTimeLimit (New-TimeSpan -Seconds 0)
Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger @($triggerLogon, $triggerRepeat) `
  -Principal $principal -Settings $settings -Description "Noutbukni masofadan bloklash/ochish agenti" -Force | Out-Null

Write-Host "5/6 Yangilovchi sozlanmoqda (SYSTEM, har 10 daqiqada)..."
$uAction = New-ScheduledTaskAction -Execute "powershell.exe" `
  -Argument "-NoProfile -NonInteractive -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$(Join-Path $BinDir 'update.ps1')`""
$uStartup = New-ScheduledTaskTrigger -AtStartup
$uRepeat  = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(2) -RepetitionInterval (New-TimeSpan -Minutes 10)
$uPrincipal = New-ScheduledTaskPrincipal -UserId $SystemName -LogonType ServiceAccount -RunLevel Highest
$uSettings = New-ScheduledTaskSettingsSet -MultipleInstances IgnoreNew -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
  -StartWhenAvailable -ExecutionTimeLimit (New-TimeSpan -Minutes 30)
Register-ScheduledTask -TaskName $UpdaterTask -Action $uAction -Trigger @($uStartup, $uRepeat) `
  -Principal $uPrincipal -Settings $uSettings -Description "MdmAgent yangilovchisi va masofadan o'chiruvchisi" -Force | Out-Null

Write-Host "6/6 Agent ishga tushirilmoqda..."
Start-ScheduledTask -TaskName $TaskName

Write-Host ""
Write-Host "Tayyor! Bir necha soniyadan keyin noutbuk veb-panelda paydo bo'ladi." -ForegroundColor Green
Write-Host "Log fayllari: $DataDir"
