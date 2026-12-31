# Idempotently maps local RFC 2606 .test domains to 127.0.0.1 in Windows hosts file.
# Requires Administrator PowerShell. Never modifies public DNS.
$ErrorActionPreference = 'Stop'
$hostsPath = Join-Path $env:WINDIR 'System32\drivers\etc\hosts'
$entries = @('mail.yesode.test', 'identity.yesode.test', 'inbox.yesode.test')
$content = Get-Content -LiteralPath $hostsPath -ErrorAction Stop
$missing = @()
foreach ($hostName in $entries) {
  if (-not ($content | Where-Object { $_ -match "^\s*127\.0\.0\.1\s+.*\b$([regex]::Escape($hostName))\b" })) {
    $missing += $hostName
  }
}
if ($missing.Count -eq 0) {
  Write-Host '[setup-windows-hosts] All .yesode.test entries already present.'
  exit 0
}
$line = "`r`n# Yesode local dev (RFC 2606 .test)`r`n127.0.0.1 $($missing -join ' ')`r`n"
Add-Content -LiteralPath $hostsPath -Value $line -Encoding ASCII
Write-Host "[setup-windows-hosts] Added: $($missing -join ', ')"
