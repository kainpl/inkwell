; Explorer integration that Tauri's fileAssociations do not cover: a menu item that
; stays when another app is the default, entries in "Open with", and a clean uninstall.
; Keep the extensions in sync with src/opened.rs and tauri.conf.json.

!define INKWELL_CLASSES "Software\Classes"
!define INKWELL_MARKDOWN "Inkwell.Markdown"
!define INKWELL_TEXT "Inkwell.Text"

!macro INKWELL_EACH_MARKDOWN MACRO
  !insertmacro ${MACRO} "md"
  !insertmacro ${MACRO} "markdown"
  !insertmacro ${MACRO} "mdown"
  !insertmacro ${MACRO} "mkd"
!macroend

; Before a reinstall, put back the previous class. Otherwise Tauri would save our own
; class as the one to restore.
!macro INKWELL_RESTORE_CLASS EXT
  ReadRegStr $R0 SHCTX "${INKWELL_CLASSES}\.${EXT}" ""
  ${If} $R0 == "${INKWELL_MARKDOWN}"
    ReadRegStr $R0 SHCTX "${INKWELL_CLASSES}\.${EXT}" "${INKWELL_MARKDOWN}_backup"
    ${If} $R0 == "${INKWELL_MARKDOWN}"
      StrCpy $R0 ""
    ${EndIf}
    WriteRegStr SHCTX "${INKWELL_CLASSES}\.${EXT}" "" "$R0"
  ${EndIf}
!macroend

; Tauri restores the saved class on uninstall. Save the current one if another app has
; taken the extension since then.
!macro INKWELL_KEEP_CLASS EXT
  !insertmacro INKWELL_RESTORE_CLASS "${EXT}"
  WriteRegStr SHCTX "${INKWELL_CLASSES}\.${EXT}" "${INKWELL_MARKDOWN}_backup" "$R0"
!macroend

!macro INKWELL_CLEAN_CLASS EXT
  DeleteRegValue SHCTX "${INKWELL_CLASSES}\.${EXT}" "${INKWELL_MARKDOWN}_backup"
  ; An empty value would hide a class registered for all users.
  ReadRegStr $R0 SHCTX "${INKWELL_CLASSES}\.${EXT}" ""
  ${If} $R0 == ""
    DeleteRegValue SHCTX "${INKWELL_CLASSES}\.${EXT}" ""
  ${EndIf}
  DeleteRegKey /ifempty SHCTX "${INKWELL_CLASSES}\.${EXT}"
!macroend

; $R1 holds the menu label.
!macro INKWELL_ADD_MENU EXT CLASS
  WriteRegStr SHCTX "${INKWELL_CLASSES}\SystemFileAssociations\.${EXT}\shell\Inkwell" "" "$R1"
  WriteRegStr SHCTX "${INKWELL_CLASSES}\SystemFileAssociations\.${EXT}\shell\Inkwell" "Icon" "$\"$INSTDIR\${MAINBINARYNAME}.exe$\",0"
  WriteRegStr SHCTX "${INKWELL_CLASSES}\SystemFileAssociations\.${EXT}\shell\Inkwell\command" "" "$\"$INSTDIR\${MAINBINARYNAME}.exe$\" $\"%1$\""
  WriteRegStr SHCTX "${INKWELL_CLASSES}\.${EXT}\OpenWithProgids" "${CLASS}" ""
!macroend

!macro INKWELL_REMOVE_MENU EXT CLASS
  DeleteRegKey SHCTX "${INKWELL_CLASSES}\SystemFileAssociations\.${EXT}\shell\Inkwell"
  DeleteRegKey /ifempty SHCTX "${INKWELL_CLASSES}\SystemFileAssociations\.${EXT}\shell"
  DeleteRegKey /ifempty SHCTX "${INKWELL_CLASSES}\SystemFileAssociations\.${EXT}"
  DeleteRegValue SHCTX "${INKWELL_CLASSES}\.${EXT}\OpenWithProgids" "${CLASS}"
  DeleteRegKey /ifempty SHCTX "${INKWELL_CLASSES}\.${EXT}\OpenWithProgids"
  DeleteRegKey /ifempty SHCTX "${INKWELL_CLASSES}\.${EXT}"
!macroend

!macro INKWELL_ADD_MARKDOWN_MENU EXT
  !insertmacro INKWELL_ADD_MENU "${EXT}" "${INKWELL_MARKDOWN}"
!macroend

!macro INKWELL_REMOVE_MARKDOWN_MENU EXT
  !insertmacro INKWELL_REMOVE_MENU "${EXT}" "${INKWELL_MARKDOWN}"
!macroend

!macro NSIS_HOOK_PREINSTALL
  !insertmacro INKWELL_EACH_MARKDOWN INKWELL_RESTORE_CLASS
!macroend

!macro NSIS_HOOK_POSTINSTALL
  ; The installer is English, so follow the Windows display language instead.
  System::Call "kernel32::GetUserDefaultUILanguage() i .R1"
  IntOp $R1 $R1 & 0x3FF
  ${If} $R1 = 0x22
    StrCpy $R1 "Відкрити в Inkwell"
  ${Else}
    StrCpy $R1 "Open in Inkwell"
  ${EndIf}
  !insertmacro INKWELL_EACH_MARKDOWN INKWELL_ADD_MARKDOWN_MENU

  ; Plain text gets the menu item and an "Open with" entry, never a new default app.
  !insertmacro INKWELL_ADD_MENU "txt" "${INKWELL_TEXT}"
  WriteRegStr SHCTX "${INKWELL_CLASSES}\${INKWELL_TEXT}" "" "Text Document"
  WriteRegStr SHCTX "${INKWELL_CLASSES}\${INKWELL_TEXT}\DefaultIcon" "" "$\"$INSTDIR\icons\text.ico$\",0"
  WriteRegStr SHCTX "${INKWELL_CLASSES}\${INKWELL_TEXT}\shell\open\command" "" "$\"$INSTDIR\${MAINBINARYNAME}.exe$\" $\"%1$\""

  ; Tauri sets the application icon for associated files.
  WriteRegStr SHCTX "${INKWELL_CLASSES}\${INKWELL_MARKDOWN}\DefaultIcon" "" "$\"$INSTDIR\icons\markdown.ico$\",0"

  ; Show the standard "Open" instead of a second Inkwell item when it is the default app.
  DeleteRegValue SHCTX "${INKWELL_CLASSES}\${INKWELL_MARKDOWN}\shell\open" ""
  !insertmacro UPDATEFILEASSOC
!macroend

!macro NSIS_HOOK_PREUNINSTALL
  !insertmacro INKWELL_EACH_MARKDOWN INKWELL_KEEP_CLASS
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  !insertmacro INKWELL_EACH_MARKDOWN INKWELL_CLEAN_CLASS
  !insertmacro INKWELL_EACH_MARKDOWN INKWELL_REMOVE_MARKDOWN_MENU
  !insertmacro INKWELL_REMOVE_MENU "txt" "${INKWELL_TEXT}"
  DeleteRegKey /ifempty SHCTX "${INKWELL_CLASSES}\SystemFileAssociations"
  DeleteRegKey SHCTX "${INKWELL_CLASSES}\${INKWELL_TEXT}"
  !insertmacro UPDATEFILEASSOC
!macroend
