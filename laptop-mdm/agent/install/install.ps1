<#
  MdmAgent o'rnatuvchisi. Administrator sifatida ishga tushiring:

  powershell -ExecutionPolicy Bypass -File .\install.ps1 `
      -ServerUrl "https://mdm.sizningsaytingiz.uz" `
      -EnrollKey "serverdagi ENROLL_KEY" `
      -Contact "Ochish uchun: +998 90 123 45 67"
#>
param(
  [Parameter(Mandatory = $true)] [string] $ServerUrl,
  [Parameter(Mandatory = $true)] [string] $EnrollKey,
  [string] $Contact = "",
  # electron-builder chiqargan papka (MdmAgent.exe shu yerda bo'ladi)
  [string] $SourceDir = (Join-Path $PSScriptRoot "..\dist\win-unpacked")
)

$ErrorActionPreference = "Stop"

# --- Administrator huquqini tekshirish ---
$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole(
  [Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $isAdmin) { throw "Bu skriptni Administrator sifatida ishga tushiring." }

$SourceDir = (Resolve-Path $SourceDir).Path
if (-not (Test-Path (Join-Path $SourceDir "MdmAgent.exe"))) {
  throw "MdmAgent.exe topilmadi: $SourceDir. Avval agent papkasida 'npm run build' bajaring."
}

$InstallDir = Join-Path $env:ProgramFiles "MdmAgent"
$HomeDir    = Join-Path $env:ProgramData "MdmAgent"
$DataDir    = Join-Path $HomeDir "data"
$TaskName   = "MdmAgent"

# SID orqali guruh nomlari (rus/o'zbek Windows'da ham to'g'ri ishlaydi)
$UsersSid  = "*S-1-5-32-545"
$AdminsSid = "*S-1-5-32-544"
$SystemSid = "*S-1-5-18"
$UsersName = (New-Object Security.Principal.SecurityIdentifier "S-1-5-32-545").Translate([Security.Principal.NTAccount]).Value

Write-Host "1/5 Eski jarayonlar to'xtatilmoqda..."
Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue | Stop-ScheduledTask -ErrorAction SilentlyContinue
Get-Process -Name "MdmAgent" -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
Start-Sleep -Seconds 1

Write-Host "2/5 Fayllar nusxalanmoqda: $InstallDir"
if (Test-Path $InstallDir) { Remove-Item $InstallDir -Recurse -Force }
New-Item -ItemType Directory -Path $InstallDir -Force | Out-Null
Copy-Item -Path (Join-Path $SourceDir "*") -Destination $InstallDir -Recurse -Force

Write-Host "3/5 Sozlamalar yozilmoqda: $HomeDir"
New-Item -ItemType Directory -Path $DataDir -Force | Out-Null
$config = [ordered]@{
  serverUrl = $ServerUrl.TrimEnd("/")
  enrollKey = $EnrollKey
  contact   = $Contact
} | ConvertTo-Json
# BOM'siz UTF-8 (JSON uchun)
[IO.File]::WriteAllText((Join-Path $HomeDir "config.json"), $config, (New-Object Text.UTF8Encoding $false))

# Ruxsatlar: config.json'ni oddiy foydalanuvchi faqat o'qiy oladi, data/ ga yoza oladi
icacls $HomeDir /inheritance:r /grant:r "${SystemSid}:(OI)(CI)F" "${AdminsSid}:(OI)(CI)F" "${UsersSid}:(OI)(CI)RX" | Out-Null
icacls $DataDir /grant "${UsersSid}:(OI)(CI)M" | Out-Null

Write-Host "4/5 Avtomatik ishga tushish sozlanmoqda (Task Scheduler)..."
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

Register-ScheduledTask -TaskName $TaskName `
  -Action $action `
  -Trigger @($triggerLogon, $triggerRepeat) `
  -Principal $principal `
  -Settings $settings `
  -Description "Noutbukni masofadan bloklash/ochish agenti" `
  -Force | Out-Null

Write-Host "5/5 Agent ishga tushirilmoqda..."
Start-ScheduledTask -TaskName $TaskName

Write-Host ""
Write-Host "Tayyor! Bir necha soniyadan keyin noutbuk veb-panelda paydo bo'ladi." -ForegroundColor Green
Write-Host "Log fayli: $(Join-Path $DataDir 'agent.log')"
