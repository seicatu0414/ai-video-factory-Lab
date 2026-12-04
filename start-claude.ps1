# ASCII-only script: compatible with Windows PowerShell 5.1 and PowerShell 7.
# Keep both repositories next to each other, under the same parent directory.
$ErrorActionPreference = "Stop"

$implementation = (Resolve-Path -LiteralPath $PSScriptRoot).Path
$specification = Join-Path (Split-Path $implementation -Parent) "ai-trivia-video-factory-lab"
$specInstructions = Join-Path $specification "CLAUDE.md"
if (-not (Test-Path -LiteralPath (Join-Path $specification "docs/lab/requirements.md") -PathType Leaf)) {
    throw "Lab specification marker missing."
}

if (-not (Test-Path -LiteralPath $specInstructions -PathType Leaf)) {
    throw "Missing specification instructions: $specInstructions"
}
if ((Get-Item -LiteralPath $specInstructions).Length -eq 0) {
    throw "Specification CLAUDE.md is empty: $specInstructions"
}
if (-not (Get-Command claude -ErrorAction SilentlyContinue)) {
    throw "Claude Code CLI not found. Check installation and PATH."
}

$variableName = "CLAUDE_CODE_ADDITIONAL_DIRECTORIES_CLAUDE_MD"
$oldValue = [Environment]::GetEnvironmentVariable($variableName, "Process")

Push-Location $implementation
try {
    # --add-dir permits file access; this flag also enables instruction loading.
    [Environment]::SetEnvironmentVariable($variableName, "1", "Process")

    Write-Host "Implementation: $implementation"
    Write-Host "Specification: $specification"
    Write-Host "In Claude Code, run /context all to verify loaded memory files."
    & claude --add-dir $specification @args
}
finally {
    [Environment]::SetEnvironmentVariable($variableName, $oldValue, "Process")
    Pop-Location
}
