; Bir bosishli o'rnatuvchi uchun qo'shimcha qadamlar (electron-builder NSIS).
; Fayl nomi: MdmAgent-Setup_<do'kon kaliti>.exe — kalitni install.ps1 fayl nomidan o'qiydi.

!macro customInstall
  DetailPrint "MdmAgent sozlanmoqda..."
  nsExec::ExecToLog 'powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "$INSTDIR\resources\install\install.ps1" -FromInstaller -InstallerName "$EXEFILE"'
  Pop $0
  StrCmp $0 "0" mdm_ok 0
    MessageBox MB_ICONSTOP "MdmAgent sozlanmadi (kod: $0).$\r$\nO'rnatuvchini do'kon panelidan qayta yuklab oling — fayl nomida do'kon kaliti bo'lishi kerak.$\r$\nFayl nomi: $EXEFILE"
  mdm_ok:
!macroend

!macro customUnInstall
  nsExec::ExecToLog 'powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "$INSTDIR\resources\install\uninstall.ps1" -FromInstaller -Quiet'
  Pop $0
!macroend
