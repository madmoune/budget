$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Security
$folder = Join-Path $env:LOCALAPPDATA 'BudgetPlaid'
[void](New-Item -ItemType Directory -Force -Path $folder)
$mode = Read-Host 'Environnement Plaid (sandbox ou production)'
if ($mode -notin 'production','sandbox') { throw 'Environnement invalide' }
$id = (Read-Host 'Client ID Plaid').Trim()
$secret = Read-Host 'Secret Plaid (saisie masquee)' -AsSecureString
$key = [System.Net.NetworkCredential]::new('', $secret).Password.Trim()
if (!$id -or !$key) { throw 'Identifiants manquants' }
$json = @{client_id=$id; secret=$key; mode=$mode.ToLowerInvariant()} | ConvertTo-Json
$bytes = [Text.Encoding]::UTF8.GetBytes($json)
$encrypted = [Security.Cryptography.ProtectedData]::Protect($bytes,$null,'CurrentUser')
[IO.File]::WriteAllBytes((Join-Path $folder 'config.bin'),$encrypted)
Write-Host 'Configuration enregistree. Lancez npm run plaid.'
