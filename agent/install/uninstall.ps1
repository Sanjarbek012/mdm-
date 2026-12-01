<#
  MdmAgent'ni olib tashlash. Administrator sifatida ishga tushiring:
    powershell -ExecutionPolicy Bypass -File .\uninstall.ps1

  -KeepData       C:\ProgramData\MdmAgent saqlanib qoladi
  -Quiet          savol-javobsiz (yangilovchi masofadan o'chirganda shunday chaqiradi)
  -FromInstaller  bir bosishli o'rnatuvchining "Uninstall" qismi chaqirganda (fayllarni o'rnatuvchi o'zi o'chiradi)
#>
param([switch] $KeepData, [switch] $Quiet, [switch] $FromInstaller)

$ErrorActionPreference = "Continue"
$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole(
  [Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $isAdmin) { throw "Bu skriptni Administrator sifatida ishga tushiring." }

$InstallDir = Join-Path $env:ProgramFiles "MdmAgent"
$HomeDir    = Join-Path $env:ProgramData "MdmAgent"
function Say($m) { if (-not $Quiet) { Write-Host $m } }

Say "Vazifalar o'chirilmoqda..."
foreach ($t in @("MdmAgent", "MdmAgentUpdater")) {
  if (Get-ScheduledTask -TaskName $t -ErrorAction SilentlyContinue) {
    Stop-ScheduledTask -TaskName $t -ErrorAction SilentlyContinue
    Unregister-ScheduledTask -TaskName $t -Confirm:$false -ErrorAction SilentlyContinue
  }
}

Say "Jarayon to'xtatilmoqda..."
Get-Process -Name "MdmAgent" -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
Start-Sleep -Seconds 2

# Bir bosishli o'rnatuvchi bilan o'rnatilgan bo'lsa — uning o'z uninstaller'i (Windows "Programs" ro'yxatidan ham chiqadi)
$nsisUninstaller = Get-ChildItem $InstallDir -Filter "Uninstall*.exe" -ErrorAction SilentlyContinue | Select-Object -First 1
if (-not $FromInstaller -and $nsisUninstaller) {
  Say "O'rnatuvchi orqali olib tashlanmoqda..."
  Start-Process -FilePath $nsisUninstaller.FullName -ArgumentList "/S" -Wait
}

if (-not $FromInstaller) {
  Say "Fayllar o'chirilmoqda..."
  if (Test-Path $InstallDir) { Remove-Item $InstallDir -Recurse -Force -ErrorAction SilentlyContinue }
  foreach ($d in @("$InstallDir.new", "$InstallDir.old")) { if (Test-Path $d) { Remove-Item $d -Recurse -Force -ErrorAction SilentlyContinue } }
}
if (-not $KeepData -and (Test-Path $HomeDir)) { Remove-Item $HomeDir -Recurse -Force -ErrorAction SilentlyContinue }

Say "MdmAgent olib tashlandi."
