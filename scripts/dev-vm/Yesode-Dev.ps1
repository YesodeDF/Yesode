# Yesode integrated dev bridge (Windows PowerShell 5.1+).
# Uses dedicated isolated SSH key ~/.ssh/yesode-dev-vm for user `yesode-dev` on yesode-ci-local-01.
# Never modifies or widens ~/.ssh/yesode-antigravity-ci (yesode-runner).
#
# Full automation after initial -Action Setup:
#   npm run start:mail
# Automatically ensures: repo sync (when -Sync or requested), VM stack up,
# exported VM dev CA, local Windows HTTPS certificate for mail.yesode.test
# (private key stays strictly on Windows), SSH loopback tunnels, SNI router,
# and Vite HTTPS hot reload with full TLS validation preserved.
[CmdletBinding()]
param(
    [ValidateSet('Setup','Sync','Up','Down','Status','Reset','Clean','Restart','Logs','Invites','Identities','GrantSocial','GrantDevMailbox','StartMail')]
    [string]$Action = 'Status',
    [string]$VmIp = '',
    [string]$Service = '',
    [switch]$Rebuild,
    [switch]$TrustCa,
    [switch]$SyncOnStart,
    [string]$FilipeSub = '',
    [string]$DaviSub = '',
    [string]$TargetSub = '',
    [int]$HttpsPort = 8443,
    [string]$Repos = 'D:\Repos'
)
$ErrorActionPreference = 'Stop'

$sshBin = Join-Path $env:WINDIR 'System32\OpenSSH\ssh.exe'
$scpBin = Join-Path $env:WINDIR 'System32\OpenSSH\scp.exe'
$keygenBin = Join-Path $env:WINDIR 'System32\OpenSSH\ssh-keygen.exe'
$keyPath = Join-Path $env:USERPROFILE '.ssh\yesode-dev-vm'
$localState = Join-Path $env:LOCALAPPDATA 'yesode-dev'
$localTls = Join-Path $localState 'tls'
$configPath = Join-Path $localState 'vm-ip.txt'
$caPath = Join-Path $localTls 'vm-internal-ca.crt'
$mailCaKey = Join-Path $localTls 'mail-local-ca.key'
$mailCaCert = Join-Path $localTls 'mail-local-ca.crt'
$mailLeafKey = Join-Path $localTls 'mail.yesode.test.key'
$mailLeafCert = Join-Path $localTls 'mail.yesode.test.crt'
$invitesPath = Join-Path $localState 'invites.json'
$common = @('-o','ForwardAgent=no','-o','ConnectTimeout=10','-o','ServerAliveInterval=20','-o','ServerAliveCountMax=6')

New-Item -ItemType Directory -Force -Path $localState, $localTls | Out-Null

function Resolve-OpenSsl {
    $cmd = Get-Command openssl -ErrorAction SilentlyContinue
    if ($cmd) { return $cmd.Source }
    foreach ($candidate in @(
        'C:\Program Files\Git\usr\bin\openssl.exe',
        'C:\Program Files\OpenSSL-Win64\bin\openssl.exe'
    )) {
        if (Test-Path -LiteralPath $candidate) { return $candidate }
    }
    throw 'OpenSSL not found on Windows (expected in PATH or Git for Windows usr\bin\openssl.exe).'
}

function Restrict-FileAcl([string]$Path) {
    $user = [System.Security.Principal.WindowsIdentity]::GetCurrent().Name
    $acl = Get-Acl -LiteralPath $Path
    $acl.SetAccessRuleProtection($true, $false)
    foreach ($rule in @($acl.Access)) { [void]$acl.RemoveAccessRule($rule) }
    $rule = New-Object System.Security.AccessControl.FileSystemAccessRule($user, 'FullControl', 'Allow')
    $acl.AddAccessRule($rule)
    Set-Acl -LiteralPath $Path -AclObject $acl
}

function Ensure-LocalMailCert([switch]$ImportTrust) {
    $openssl = Resolve-OpenSsl
    $needCa = (-not (Test-Path -LiteralPath $mailCaCert)) -or (-not (Test-Path -LiteralPath $mailCaKey))
    if ($needCa) {
        & $openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:prime256v1 -nodes -days 365 `
            -subj '/CN=yesode-windows-mail-dev-ca' `
            -keyout $mailCaKey -out $mailCaCert
        if ($LASTEXITCODE -ne 0) { throw 'Failed to generate local mail dev CA.' }
        Restrict-FileAcl $mailCaKey
        Write-Host "[Yesode-Dev] Generated local Windows dev CA (private key kept strictly on Windows): $mailCaCert"
    }

    $needLeaf = (-not (Test-Path -LiteralPath $mailLeafCert)) -or (-not (Test-Path -LiteralPath $mailLeafKey))
    if ($needLeaf) {
        $csr = Join-Path $localTls 'mail.yesode.test.csr'
        $ext = Join-Path $localTls 'mail.yesode.test.ext'
        $srl = Join-Path $localTls 'mail-local-ca.srl'
        try {
            & $openssl req -newkey ec -pkeyopt ec_paramgen_curve:prime256v1 -nodes `
                -subj '/CN=mail.yesode.test' `
                -keyout $mailLeafKey -out $csr
            if ($LASTEXITCODE -ne 0) { throw 'Failed to generate mail.yesode.test CSR.' }
            Restrict-FileAcl $mailLeafKey
            [IO.File]::WriteAllText($ext, "subjectAltName=DNS:mail.yesode.test,DNS:localhost,IP:127.0.0.1`nextendedKeyUsage=serverAuth`n", [Text.Encoding]::ASCII)
            & $openssl x509 -req -in $csr -CA $mailCaCert -CAkey $mailCaKey -CAcreateserial -CAserial $srl `
                -out $mailLeafCert -days 30 -extfile $ext
            if ($LASTEXITCODE -ne 0) { throw 'Failed to sign mail.yesode.test leaf cert.' }
            Write-Host "[Yesode-Dev] Generated local TLS cert for mail.yesode.test: $mailLeafCert"
        } finally {
            Remove-Item -LiteralPath $csr, $ext -Force -ErrorAction SilentlyContinue
        }
    }

    if ($ImportTrust) {
        Import-CaIfMissing -CertFile $mailCaCert -Label 'Windows mail dev CA'
    }
}

function Import-CaIfMissing([string]$CertFile, [string]$Label) {
    $cert = New-Object System.Security.Cryptography.X509Certificates.X509Certificate2($CertFile)
    $existing = Get-ChildItem -Path 'Cert:\CurrentUser\Root' | Where-Object { $_.Thumbprint -eq $cert.Thumbprint }
    if (-not $existing) {
        certutil -user -addstore Root $CertFile | Out-Host
        if ($LASTEXITCODE -ne 0) { throw "Failed to trust $Label in CurrentUser\Root." }
        Write-Host "[Yesode-Dev] Trusted $Label ($($cert.Thumbprint)) in CurrentUser\Root."
    } else {
        Write-Host "[Yesode-Dev] $Label already trusted ($($cert.Thumbprint))."
    }
}

if (-not $VmIp -and (Test-Path -LiteralPath $configPath)) {
    $VmIp = (Get-Content -LiteralPath $configPath -Raw).Trim()
}
if (-not $VmIp) {
    throw 'Pass -VmIp <192.168.15.x> (saved locally after Setup).'
}
if ($VmIp -notmatch '^192\.168\.15\.[0-9]{1,3}$' -or [int]($VmIp.Split('.')[-1]) -gt 254) {
    throw 'Expected a local Hyper-V VM IP in 192.168.15.0/24.'
}
[IO.File]::WriteAllText($configPath, $VmIp, [Text.Encoding]::ASCII)

function Format-SanitizedDiagnostics([object[]]$Lines, [int]$MaxLines = 60) {
    $sanitized = New-Object System.Collections.Generic.List[string]
    $inPrivateKey = $false
    foreach ($item in $Lines) {
        if ($null -eq $item) { continue }
        $line = if ($item -is [System.Management.Automation.ErrorRecord]) {
            $item.Exception.Message
        } else {
            [string]$item
        }
        if ($line -match '-----BEGIN .*PRIVATE KEY-----') {
            $inPrivateKey = $true
            $sanitized.Add('<redacted-private-key>')
            continue
        }
        if ($inPrivateKey) {
            if ($line -match '-----END .*PRIVATE KEY-----') {
                $inPrivateKey = $false
            }
            continue
        }
        $line = [regex]::Replace($line, '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}', '<redacted-email>')
        $line = [regex]::Replace($line, '(?i)\b(Bearer|Basic)\s+[^ "\r\n&,};]+', '$1 <redacted>')
        $line = [regex]::Replace($line, '(?i)otpauth://[^ "\r\n&,};]+', 'otpauth://<redacted>')
        $line = [regex]::Replace($line, '(?i)(client_secret=|Password=|password["=: ]+|token["=: ]+|secret["=: ]+|api[_-]?key["=: ]+|authorization["=: ]+)[^ "&,};]*', '$1<redacted>')
        $line = [regex]::Replace($line, '(?i)(postgres(?:ql)?://[^:/\s]+:)[^@\s]+(@)', '$1<redacted>$2')
        $sanitized.Add($line)
    }
    if ($sanitized.Count -gt $MaxLines) {
        return @($sanitized.GetRange($sanitized.Count - $MaxLines, $MaxLines))
    }
    return @($sanitized)
}

function Invoke-DevCtl([string]$RemoteCmd) {
    if (-not (Test-Path -LiteralPath $keyPath)) {
        throw "Dedicated key missing ($keyPath). Run -Action Setup -VmIp $VmIp first."
    }
    $prevEap = $ErrorActionPreference
    $exitCode = 0
    $out = @()
    try {
        $ErrorActionPreference = 'Continue'
        $out = @(& $sshBin @common -T -i $keyPath -o IdentitiesOnly=yes -o BatchMode=yes -o StrictHostKeyChecking=yes -o ClearAllForwardings=yes "yesode-dev@$VmIp" $RemoteCmd 2>&1)
        $exitCode = $LASTEXITCODE
    } finally {
        $ErrorActionPreference = $prevEap
    }
    if ($exitCode -ne 0) {
        $actionName = ($RemoteCmd.Trim() -split '\s+')[0]
        if ($actionName -notin @('bridge-secret', 'export-ca')) {
            $diag = Format-SanitizedDiagnostics -Lines $out
            if ($diag.Count -gt 0) {
                Write-Host "[Yesode-Dev] Sanitized diagnostics for '$actionName' (exit $exitCode):" -ForegroundColor Yellow
                foreach ($line in $diag) {
                    Write-Host "  $line" -ForegroundColor Yellow
                }
            }
        }
        throw "yesode-dev-ctl '$RemoteCmd' failed (exit $exitCode)."
    }
    return @($out | Where-Object { $_ -isnot [System.Management.Automation.ErrorRecord] })
}

function Invoke-RepoSync {
    $stage = Join-Path $env:TEMP ('yesode-dev-sync-' + [guid]::NewGuid().ToString('N'))
    New-Item -ItemType Directory -Path $stage | Out-Null
    try {
        $repoSpecs = @(
            @{ Name = 'identity';  Path = (Join-Path $Repos 'identity') },
            @{ Name = 'messaging'; Path = (Join-Path $Repos 'messaging') },
            @{ Name = 'yesode';    Path = (Join-Path $Repos 'Yesod') }
        )
        $metaLines = @()
        foreach ($spec in $repoSpecs) {
            $name = $spec.Name
            $dir = $spec.Path
            $objFmt = (& git.exe -C $dir rev-parse --show-object-format).Trim()
            if ($LASTEXITCODE -ne 0 -or $objFmt -notin @('sha1','sha256')) {
                throw "Unsupported or unreadable Git object format for $name ($objFmt)."
            }
            $sha = (& git.exe -C $dir rev-parse HEAD).Trim()
            if ($LASTEXITCODE -ne 0 -or ($objFmt -eq 'sha1' -and $sha -notmatch '^[a-f0-9]{40}$') -or ($objFmt -eq 'sha256' -and $sha -notmatch '^[a-f0-9]{64}$')) {
                throw "Invalid full HEAD SHA for $name ($objFmt): $sha"
            }
            Write-Host "[Yesode-Dev] Bundling $name (format=$objFmt, sha=$sha)..."
            $bundlePath = Join-Path $stage "$name.bundle"
            & git.exe -C $dir bundle create $bundlePath HEAD
            if ($LASTEXITCODE -ne 0) { throw "git bundle failed for $name" }
            $digest = (Get-FileHash -LiteralPath $bundlePath -Algorithm SHA256).Hash.ToLowerInvariant()
            $metaLines += "$name|$objFmt|$sha|$digest"
        }
        [IO.File]::WriteAllText((Join-Path $stage 'manifest.txt'), ($metaLines -join "`n") + "`n", [Text.Encoding]::ASCII)

        $dirName = Split-Path -Leaf $stage
        & $scpBin @common -r $stage "filipe@${VmIp}:/home/filipe/"
        if ($LASTEXITCODE -ne 0) { throw 'SCP bundles failed.' }

        # Safely copy bundles out of /home/filipe into a private yesode-dev temp dir (never opens /home/filipe to yesode-dev).
        # Initializes each target repo with the exact Git object-format (sha256 for identity/messaging, sha1 for yesode)
        # and verifies the full SHA after checkout.
        $remoteScript = @'
set -euo pipefail
STAGE_DIR="$1"
DEV_USER="yesode-dev"
DEV_REPOS="/srv/yesode-dev/repos"
cd "$STAGE_DIR"
chmod 700 "$STAGE_DIR"
DEV_WORK="$(sudo -H -u "$DEV_USER" mktemp -d /srv/yesode-dev/.sync.XXXXXX)"
trap 'sudo -H -u "$DEV_USER" rm -rf -- "$DEV_WORK"; rm -rf -- "$STAGE_DIR"' EXIT

while IFS='|' read -r name fmt expected_sha expected_hash; do
  [[ -n "$name" ]] || continue
  [[ "$fmt" == "sha1" || "$fmt" == "sha256" ]] || { echo "Invalid format: $fmt" >&2; exit 1; }
  actual_hash="$(sha256sum "${name}.bundle" | awk '{print $1}')"
  [[ "$actual_hash" == "$expected_hash" ]] || { echo "Checksum mismatch for ${name}.bundle" >&2; exit 1; }
  sudo -H -u "$DEV_USER" sh -c 'cat > "$1"' sh "${DEV_WORK}/${name}.bundle" < "${name}.bundle"
  sudo -H -u "$DEV_USER" bash -s -- "$DEV_REPOS/$name" "${DEV_WORK}/${name}.bundle" "$fmt" "$expected_sha" "$name" <<'INNER'
set -euo pipefail
TARGET="$1"
BUNDLE="$2"
FMT="$3"
EXPECTED_SHA="$4"
NAME="$5"
mkdir -p "$TARGET"
if [[ ! -d "$TARGET/.git" ]]; then
  git init --quiet --object-format="$FMT" "$TARGET"
else
  EXISTING_FMT="$(git -C "$TARGET" rev-parse --show-object-format)"
  if [[ "$EXISTING_FMT" != "$FMT" ]]; then
    echo "ERROR: $NAME existing object-format ($EXISTING_FMT) != expected ($FMT). Remove $TARGET before syncing." >&2
    exit 1
  fi
fi
git -C "$TARGET" bundle verify "$BUNDLE" >/dev/null
git -C "$TARGET" fetch --force --no-tags "$BUNDLE" HEAD
git -C "$TARGET" checkout --force --detach FETCH_HEAD >/dev/null
ACTUAL_SHA="$(git -C "$TARGET" rev-parse HEAD)"
if [[ "$ACTUAL_SHA" != "$EXPECTED_SHA" ]]; then
  echo "ERROR: $NAME SHA mismatch (actual=$ACTUAL_SHA expected=$EXPECTED_SHA)" >&2
  exit 1
fi
echo "[sync] OK $NAME format=$FMT sha=$ACTUAL_SHA"
INNER
done < manifest.txt
'@ -replace "`r", ''

        $encoded = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($remoteScript))
        & $sshBin @common -tt "filipe@$VmIp" "echo $encoded | base64 -d | bash -s -- /home/filipe/$dirName"
        if ($LASTEXITCODE -ne 0) { throw 'Sync onto yesode-dev failed.' }
        Write-Host '[Yesode-Dev] All three repos synced and verified (SHA-256 / SHA-1 exact match).'
    } finally {
        Remove-Item -LiteralPath $stage -Recurse -Force -ErrorAction SilentlyContinue
    }
}

function Ensure-VmCaExport([switch]$ImportTrust) {
    $caText = Invoke-DevCtl 'export-ca'
    [IO.File]::WriteAllText($caPath, ($caText -join "`n") + "`n", [Text.Encoding]::ASCII)
    Write-Host "[Yesode-Dev] Saved VM dev CA to $caPath"
    if ($ImportTrust) {
        Import-CaIfMissing -CertFile $caPath -Label 'VM dev CA'
    }
}

function Ensure-HostsWarning {
    $hostsPath = Join-Path $env:WINDIR 'System32\drivers\etc\hosts'
    $content = Get-Content -LiteralPath $hostsPath -ErrorAction SilentlyContinue
    foreach ($h in @('mail.yesode.test','identity.yesode.test','inbox.yesode.test')) {
        if (-not ($content | Where-Object { $_ -match "^\s*127\.0\.0\.1\s+.*\b$([regex]::Escape($h))\b" })) {
            Write-Warning "Missing hosts entry for $h. Run scripts\dev-vm\setup-windows-hosts.ps1 as Administrator once."
        }
    }
}

switch ($Action) {
    'Setup' {
        if (-not (Test-Path -LiteralPath $keyPath)) {
            & $keygenBin -t ed25519 -f $keyPath -C 'yesode-dev-vm'
            if ($LASTEXITCODE -ne 0) { throw 'ssh-keygen failed.' }
        }
        $msgRepo = Join-Path $Repos 'messaging'
        $prov = Join-Path $msgRepo 'infrastructure\local\dev-vm\provision-yesode-dev.sh'
        $ctl = Join-Path $msgRepo 'infrastructure\local\dev-vm\yesode-dev-ctl'
        $stage = Join-Path $env:TEMP ('yesode-dev-setup-' + [guid]::NewGuid().ToString('N'))
        New-Item -ItemType Directory -Path $stage | Out-Null
        try {
            Copy-Item -LiteralPath $prov -Destination (Join-Path $stage 'provision-yesode-dev.sh')
            Copy-Item -LiteralPath $ctl -Destination (Join-Path $stage 'yesode-dev-ctl')
            Copy-Item -LiteralPath "$keyPath.pub" -Destination (Join-Path $stage 'yesode-dev-vm.pub')
            $dirName = Split-Path -Leaf $stage
            & $scpBin @common -r $stage "filipe@${VmIp}:/home/filipe/"
            if ($LASTEXITCODE -ne 0) { throw 'SCP to VM failed.' }
            & $sshBin @common -tt "filipe@$VmIp" "set -e; cd /home/filipe/$dirName; sed -i 's/\r$//' provision-yesode-dev.sh yesode-dev-ctl yesode-dev-vm.pub; sudo bash provision-yesode-dev.sh yesode-dev-vm.pub; cd ..; rm -rf -- $dirName"
            if ($LASTEXITCODE -ne 0) { throw 'Remote yesode-dev provisioning failed.' }
            Write-Host '[Yesode-Dev] yesode-dev isolated user provisioned successfully.'
        } finally {
            Remove-Item -LiteralPath $stage -Recurse -Force -ErrorAction SilentlyContinue
        }
    }
    'Sync'            { Invoke-RepoSync }
    'Up'              { Invoke-DevCtl 'up' | Out-Host; Ensure-VmCaExport -ImportTrust:$TrustCa }
    'Down'            { Invoke-DevCtl 'down' | Out-Host }
    'Status'          { Invoke-DevCtl 'status' | Out-Host }
    'Reset'           { Invoke-DevCtl 'reset' | Out-Host; Ensure-VmCaExport -ImportTrust:$TrustCa }
    'Clean'           { Invoke-DevCtl 'clean' | Out-Host }
    'Invites'         { $json = Invoke-DevCtl 'invites'; [IO.File]::WriteAllText($invitesPath, ($json -join "`n") + "`n", (New-Object System.Text.UTF8Encoding($false))); Write-Host "[Yesode-Dev] Saved invites to $invitesPath" }
    'Identities'      { Invoke-DevCtl 'identities' | Out-Host }
    'GrantDevMailbox' {
        if (-not $TargetSub) { throw 'Pass -TargetSub <oauth-sub-uuid>' }
        Invoke-DevCtl "grant-dev-mailbox $TargetSub" | Out-Host
    }
    'Restart' {
        if (-not $Service) { throw 'Pass -Service <name>' }
        $cmd = if ($Rebuild) { "restart $Service --rebuild" } else { "restart $Service" }
        Invoke-DevCtl $cmd | Out-Host
    }
    'Logs' {
        if (-not $Service) { throw 'Pass -Service <name>' }
        Invoke-DevCtl "logs $Service" | Out-Host
    }
    'GrantSocial' {
        if (-not $FilipeSub -or -not $DaviSub) { throw 'Pass -FilipeSub <uuid> -DaviSub <uuid>' }
        Invoke-DevCtl "grant-social $FilipeSub $DaviSub" | Out-Host
    }
    'StartMail' {
        Ensure-HostsWarning
        if ($SyncOnStart) {
            Invoke-RepoSync
        }
        $statusText = (Invoke-DevCtl 'status') -join "`n"
        if ($statusText -match '\[DOWN\]') {
            Write-Host '[Yesode-Dev] Starting VM backend services (incremental build)...'
            Invoke-DevCtl 'up' | Out-Host
        }
        Ensure-VmCaExport -ImportTrust:$TrustCa
        Ensure-LocalMailCert -ImportTrust:$TrustCa
        try {
            $invJson = Invoke-DevCtl 'invites'
            [IO.File]::WriteAllText($invitesPath, ($invJson -join "`n") + "`n", (New-Object System.Text.UTF8Encoding($false)))
        } catch {
            Write-Warning 'Could not refresh invites.json (check VM stack status).'
        }
        $bridgeSecret = (Invoke-DevCtl 'bridge-secret' -join '').Trim()

        $tunnelArgs = @($common) + @(
            '-N', '-T', '-i', $keyPath, '-o', 'IdentitiesOnly=yes', '-o', 'BatchMode=yes',
            '-o', 'StrictHostKeyChecking=yes', '-o', 'ExitOnForwardFailure=yes',
            '-L', '127.0.0.1:18448:127.0.0.1:18448',
            '-L', '127.0.0.1:18449:127.0.0.1:18449',
            '-L', '127.0.0.1:18095:127.0.0.1:18095',
            "yesode-dev@$VmIp"
        )
        $tunnel = Start-Process -FilePath $sshBin -ArgumentList $tunnelArgs -PassThru -NoNewWindow
        $yesodRoot = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
        $router = $null
        try {
            $env:YESODE_DEV_HTTPS_PORT = "$HttpsPort"
            $env:YESODE_DEV_STACK = '1'
            $env:MAIL_DEV_BFF_ORIGIN = 'http://127.0.0.1:18095'
            $env:MAIL_DEV_BRIDGE_SECRET = $bridgeSecret
            $env:MAIL_DEV_ALLOWED_HOST = 'mail.yesode.test'
            $env:MAIL_DEV_TLS_CERT = $mailLeafCert
            $env:MAIL_DEV_TLS_KEY = $mailLeafKey
            $env:NODE_EXTRA_CA_CERTS = $caPath
            $router = Start-Process -FilePath node -ArgumentList (Join-Path $yesodRoot 'scripts\dev-vm\local-https-router.mjs') -PassThru -NoNewWindow
            Write-Host "[Yesode-Dev] Mail:     https://mail.yesode.test:$HttpsPort"
            Write-Host "[Yesode-Dev] Identity: https://identity.yesode.test:$HttpsPort"
            Write-Host "[Yesode-Dev] Inbox:    https://inbox.yesode.test:$HttpsPort"
            Write-Host "[Yesode-Dev] Invites:  $invitesPath"
            Set-Location $yesodRoot
            pnpm --filter @yesode/mail run dev
        } finally {
            if ($router -and -not $router.HasExited) { Stop-Process -Id $router.Id -Force }
            if ($tunnel -and -not $tunnel.HasExited) { Stop-Process -Id $tunnel.Id -Force }
        }
    }
}
