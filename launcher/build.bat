@echo off
rem Builds "Agent office.exe" from AgentOffice.cs with the C# compiler that comes with Windows.
cd /d "%~dp0"
"%WINDIR%\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /codepage:65001 /target:winexe /optimize /win32icon:app.ico /resource:banner.png,banner.png /r:System.Core.dll /out:"..\Agent office.exe" AgentOffice.cs
if not errorlevel 1 echo Built "Agent office.exe".
pause
