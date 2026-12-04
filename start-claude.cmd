@echo off
setlocal EnableExtensions DisableDelayedExpansion

rem Windows CMD launcher (works from PowerShell or cmd.exe without .ps1 execution policy).
rem Both repositories must be siblings under the same parent directory.
set "IMPLEMENTATION=%~dp0"
for %%I in ("%IMPLEMENTATION%.") do set "IMPLEMENTATION=%%~fI"
for %%I in ("%IMPLEMENTATION%\..\ai-trivia-video-factory-lab") do set "SPECIFICATION=%%~fI"
set "SPEC_INSTRUCTIONS=%SPECIFICATION%\CLAUDE.md"
if not exist "%SPECIFICATION%\docs\lab\requirements.md" (
    >&2 echo ERROR: Lab specification marker missing.
    exit /b 2
)

if not exist "%SPEC_INSTRUCTIONS%" (
    >&2 echo ERROR: Missing specification CLAUDE.md: "%SPEC_INSTRUCTIONS%"
    exit /b 2
)
for %%I in ("%SPEC_INSTRUCTIONS%") do if %%~zI EQU 0 (
    >&2 echo ERROR: Specification CLAUDE.md is empty: "%SPEC_INSTRUCTIONS%"
    exit /b 2
)
where.exe claude >nul 2>nul
if errorlevel 1 (
    >&2 echo ERROR: Claude Code CLI not found in PATH.
    exit /b 2
)

pushd "%IMPLEMENTATION%"
if errorlevel 1 (
    >&2 echo ERROR: Failed to enter implementation repository.
    exit /b 2
)

rem Child process receives this flag; caller's environment is unchanged by setlocal.
set "CLAUDE_CODE_ADDITIONAL_DIRECTORIES_CLAUDE_MD=1"
echo Implementation: "%IMPLEMENTATION%"
echo Specification: "%SPECIFICATION%"
echo In Claude Code, run /context all to verify loaded memory files.
call claude --add-dir "%SPECIFICATION%" %*
set "CLAUDE_EXIT_CODE=%errorlevel%"
popd
exit /b %CLAUDE_EXIT_CODE%
