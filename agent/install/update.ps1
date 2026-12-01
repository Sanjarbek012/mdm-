<#
  MdmAgent yangilovchisi. Task Scheduler orqali SYSTEM huquqi bilan har 10 daqiqada ishlaydi.
  Qo'lda ishga tushirish shart emas.

  1) Agent "uninstall-requested" flagini qoldirgan bo'lsa (do'kon panelda "Agentni o'chirish" bosgan) —
     agentni noutbukdan butunlay olib tashlaydi.
  2) Serverda yangi versiya bo'lsa — yuklab oladi, SHA-256 ni tekshiradi va almashtiradi.
#>
$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"

$InstallDir = Join-Path $env:ProgramFiles "MdmAgent"
$HomeDir    = Join-Path $env:ProgramData "MdmAgent"
$DataDir    = Join-Path $HomeDir "data"
$BinDir     = Join-Path $HomeDir "bin"
$LogFile    = Join-Path $DataDir "updater.log"

function Log($msg) {
  try {
    if ((Test-Path $LogFile) -and (Get-Item $LogFile).Length -gt 512KB) { Move-Item $LogFile "$LogFile.old" -Force }
    Add-Content -Path $LogFile -Value ("[{0}] {1}" -f (Get-Date -Format "yyyy-MM-dd HH:mm:ss"), $msg) -Encoding UTF8
  } catch {}
}

function Read-Json($path) {
  # BOM bo'lsa ham o'qiydi
  return (Get-Content -Raw -Encoding UTF8 $path).TrimStart([char]0xFEFF) | ConvertFrom-Json
}

function Restart-Agent {
  Get-ScheduledTask -TaskName "MdmAgent" -ErrorAction SilentlyContinue | Start-ScheduledTask -ErrorAction SilentlyContinue
}

# ---------- 1. Masofadan o'chirish ----------
if (Test-Path (Join-Path $DataDir "uninstall-requested")) {
  Log "O'chirish buyrug'i topildi — agent olib tashlanmoqda"
  & (Join-Path $BinDir "uninstall.ps1") -Quiet
  exit 0
}

# ---------- 2. Yangilanish ----------
try {
  $configFile = Join-Path $HomeDir "config.json"
  $identityFile = Join-Path $DataDir "identity.json"
  if (-not (Test-Path $configFile) -or -not (Test-Path $identityFile)) { exit 0 } # hali ro'yxatdan o'tmagan

  $config = Read-Json $configFile
  $identity = Read-Json $identityFile
  $server = $config.serverUrl.TrimEnd("/")

  [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
  $info = Invoke-RestMethod -Uri "$server/api/agent/update" -Headers @{ Authorization = "Bearer $($identity.token)" } -TimeoutSec 30
  if (-not $info.update) { exit 0 }

  Log "Yangi versiya: $($info.version). Yuklab olinmoqda..."
  $tmp = Join-Path $env:TEMP "MdmAgent-update"
  if (Test-Path $tmp) { Remove-Item $tmp -Recurse -Force }
  New-Item -ItemType Directory -Path $tmp | Out-Null
  $zip = Join-Path $tmp "update.zip"
  Invoke-WebRequest -Uri ($server + $info.url) -OutFile $zip -UseBasicParsing -TimeoutSec 600

  # Fayl buzilmagan va almashtirilmaganini tekshiramiz
  $hash = (Get-FileHash -Algorithm SHA256 $zip).Hash.ToLower()
  if ($hash -ne $info.sha256.ToLower()) { throw "SHA-256 mos kelmadi ($hash). Yangilash bekor qilindi." }

  $newDir = "$InstallDir.new"
  $oldDir = "$InstallDir.old"
  foreach ($d in @($newDir, $oldDir)) { if (Test-Path $d) { Remove-Item $d -Recurse -Force } }
  Expand-Archive -Path $zip -DestinationPath $newDir -Force
  if (-not (Test-Path (Join-Path $newDir "MdmAgent.exe"))) { throw "Arxivda MdmAgent.exe yo'q" }

  # Bir bosishli o'rnatuvchi qoldirgan "Uninstall" faylini saqlab qolamiz
  Get-ChildItem $InstallDir -Filter "Uninstall*.exe" -ErrorAction SilentlyContinue | Copy-Item -Destination $newDir -Force

  # Agentni to'xtatib, papkalarni almashtiramiz (bloklangan bo'lsa — qayta ishga tushganda darhol bloklanadi)
  Get-Process -Name "MdmAgent" -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
  Start-Sleep -Seconds 2
  try {
    Rename-Item $InstallDir $oldDir
    Rename-Item $newDir $InstallDir
  } catch {
    Log "Almashtirishda xato: $($_.Exception.Message). Eski versiya tiklanmoqda."
    if (-not (Test-Path $InstallDir) -and (Test-Path $oldDir)) { Rename-Item $oldDir $InstallDir }
    Restart-Agent
    throw
  }
  Restart-Agent

  # Yangilovchi skriptlarning o'zini ham yangilaymiz
  $newScripts = Join-Path $InstallDir "resources\install"
  if (Test-Path $newScripts) {
    Copy-Item (Join-Path $newScripts "update.ps1") $BinDir -Force -ErrorAction SilentlyContinue
    Copy-Item (Join-Path $newScripts "uninstall.ps1") $BinDir -Force -ErrorAction SilentlyContinue
  }
  Remove-Item $oldDir -Recurse -Force -ErrorAction SilentlyContinue
  Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue
  Log "Yangilandi: v$($info.version)"
} catch {
  Log "Xato: $($_.Exception.Message)"
  exit 1
}
