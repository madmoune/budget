import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';

const folder = join(process.env.LOCALAPPDATA, 'BudgetPlaid');
function transform(bytes, action) {
  const result = spawnSync(
    'powershell.exe',
    [
      '-NoProfile',
      '-NonInteractive',
      '-Command',
      `
    $ErrorActionPreference='Stop'
    Add-Type -AssemblyName System.Security
    $bytes=[Convert]::FromBase64String([Console]::In.ReadToEnd())
    $output=[Security.Cryptography.ProtectedData]::${action}($bytes,$null,'CurrentUser')
    [Console]::Write([Convert]::ToBase64String($output))
  `,
    ],
    { input: bytes.toString('base64'), maxBuffer: 64 * 1024 * 1024, windowsHide: true },
  );
  if (result.status !== 0 || !result.stdout.length) throw Error('Échec du chiffrement Windows.');
  return Buffer.from(result.stdout.toString(), 'base64');
}
export function load(name, fallback) {
  try {
    return JSON.parse(transform(readFileSync(join(folder, name)), 'Unprotect').toString());
  } catch (error) {
    if (error.code === 'ENOENT') return fallback;
    throw error;
  }
}
export function save(name, data) {
  const file = join(folder, name);
  writeFileSync(file + '.tmp', transform(Buffer.from(JSON.stringify(data)), 'Protect'));
  renameSync(file + '.tmp', file);
}
