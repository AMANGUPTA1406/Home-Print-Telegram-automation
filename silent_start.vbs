Set fso = CreateObject("Scripting.FileSystemObject")
Set WshShell = CreateObject("WScript.Shell")

' Get the exact folder where this VBScript is located
currentFolder = fso.GetParentFolderName(WScript.ScriptFullName)

' Run the bat file using the full absolute path
WshShell.Run chr(34) & currentFolder & "\start_bot.bat" & Chr(34), 0

Set WshShell = Nothing
Set fso = Nothing