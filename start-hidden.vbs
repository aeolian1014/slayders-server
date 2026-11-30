' Starts the bot without a window (used by Windows Startup).
Set sh = CreateObject("WScript.Shell")
sh.Run """" & CreateObject("Scripting.FileSystemObject").GetParentFolderName(WScript.ScriptFullName) & "\run-forever.cmd""", 0, False
