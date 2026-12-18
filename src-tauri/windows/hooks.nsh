!macro NSIS_HOOK_PREINSTALL
  ; Close any running JiraBoard instance (e.g. minimized to system tray) before upgrading
  nsExec::ExecToLog 'taskkill /F /IM "JiraBoard.exe" /T'
!macroend
