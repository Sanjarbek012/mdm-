<#
  MdmAgent'ni olib tashlash. Administrator sifatida ishga tushiring:
  powershell -ExecutionPolicy Bypass -File .\uninstall.ps1
  -KeepData qo'shsangiz, C:\ProgramData\MdmAgent saqlanib qoladi.
#>
param([switch] $KeepData)

$ErrorActionPreference = "Stop"
$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole(
  [Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $isAdmin) { throw "Bu skriptni Administrator sifatida ishga tushiring." }

$TaskName   = "MdmAgent"
$InstallDir = Join-Path $env:ProgramFiles "MdmAgent"
$HomeDir    = Join-Path $env:ProgramData "MdmAgent"

Write-Host "Vazifa o'chirilmoqda..."
if (Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue) {
  Stop-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
  Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false
}

Write-Host "Jarayon to'xtatilmoqda..."
Get-Process -Name "MdmAgent" -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
Start-Sleep -Seconds 1

Write-Host "Fayllar o'chirilmoqda..."
if (Test-Path $InstallDir) { Remove-Item $InstallDir -Recurse -Force }
if (-not $KeepData -and (Test-Path $HomeDir)) { Remove-Item $HomeDir -Recurse -Force }

Write-Host "MdmAgent olib tashlandi. Endi uni veb-paneldan ham o'chirishingiz mumkin." -ForegroundColor Green
