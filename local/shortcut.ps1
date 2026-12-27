$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$folder = Join-Path $env:LOCALAPPDATA 'BudgetPlaid'
[void](New-Item -ItemType Directory -Path $folder -Force)
Add-Type -AssemblyName System.Drawing
$bitmap = [Drawing.Bitmap]::new("$root\public\favicon.png")
$icon = [Drawing.Icon]::FromHandle($bitmap.GetHicon())
$stream = [IO.File]::Create("$folder\Budget.ico")
try { $icon.Save($stream) }
finally { $stream.Dispose(); $icon.Dispose(); $bitmap.Dispose() }
$desktop = [Environment]::GetFolderPath('Desktop')
$shell = New-Object -ComObject WScript.Shell
$link = $shell.CreateShortcut("$desktop\Ouvrir Budget.lnk")
$link.TargetPath = (Get-Command powershell.exe).Source
$link.Arguments = '-NoProfile -NonInteractive -WindowStyle Hidden -File "' + $PSScriptRoot + '\open.ps1"'
$link.WorkingDirectory = $root
$link.IconLocation = "$folder\Budget.ico,0"
$link.Description = 'Ouvrir mon budget local'
$link.WindowStyle = 7
$link.Save()
