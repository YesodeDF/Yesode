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
    [ValidateSet('Setup','Sync','Up','Down','Status','Reset','Clean','Restart','Logs','Invites','Identities','GrantSocial','GrantDevMailbox','StartMail','StopMail')]
    [string]$Action = 'Status',
    [string]$VmIp = '',
    [string]$Service = '',
    [switch]$Rebuild,
    [switch]$TrustCa,
    [switch]$SyncOnStart,
    [switch]$NoOpen,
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
$localPidsPath = Join-Path $localState 'local-pids.json'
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

function Stop-LocalMailProcesses {
    if (Test-Path -LiteralPath $localPidsPath) {
        try {
            $rec = Get-Content -LiteralPath $localPidsPath -Raw | ConvertFrom-Json
            foreach ($prop in @('vitePid', 'routerPid', 'tunnelPid')) {
                $pidVal = $rec.$prop
                if ($pidVal -and [int]$pidVal -gt 0) {
                    $p = Get-Process -Id ([int]$pidVal) -ErrorAction SilentlyContinue
                    if ($p) {
                        Stop-Process -Id ([int]$pidVal) -Force -ErrorAction SilentlyContinue
                    }
                }
            }
        } catch {
            Write-Warning 'Could not parse local-pids.json while stopping local mail processes.'
        }
        Remove-Item -LiteralPath $localPidsPath -Force -ErrorAction SilentlyContinue
    }
    # Ensure no orphaned listener stays bound on Mail dev loopback ports.
    $ports = @(5177, $HttpsPort, 18448, 18449, 18095)
    $owners = Get-NetTCPConnection -State Listen -LocalPort $ports -ErrorAction SilentlyContinue |
        Where-Object { $_.LocalAddress -eq '127.0.0.1' } |
        Select-Object -ExpandProperty OwningProcess -Unique
    foreach ($procId in $owners) {
        $p = Get-Process -Id $procId -ErrorAction SilentlyContinue
        if ($p -and $p.ProcessName -in @('node', 'ssh')) {
            Stop-Process -Id $procId -Force -ErrorAction SilentlyContinue
        }
    }
}

function Wait-LocalMailReady([string]$Origin, [string]$CaFile, [int]$Attempts = 40) {
    $probeScript = "const fs=require('fs'),https=require('https');const ca=fs.readFileSync(process.argv[2]);const req=https.get(process.argv[1]+'/api/auth/session',{ca,timeout:3000},r=>{r.resume();r.on('end',()=>process.exit(r.statusCode===200?0:1))});req.on('error',()=>process.exit(1));req.on('timeout',()=>{req.destroy();process.exit(1)});"
    for ($i = 1; $i -le $Attempts; $i++) {
        & node -e $probeScript $Origin $CaFile *> $null
        if ($LASTEXITCODE -eq 0) { return $true }
        Start-Sleep -Milliseconds 750
    }
    return $false
}

function Show-WrapperUpgradeHint {
    $ctlPath = Join-Path $Repos 'messaging\infrastructure\local\dev-vm\yesode-dev-ctl'
    $lfHash = '<sha256-of-yesode-dev-ctl>'
    if (Test-Path -LiteralPath $ctlPath) {
        $bytes = [Text.Encoding]::UTF8.GetBytes(([IO.File]::ReadAllText($ctlPath) -replace "`r`n", "`n"))
        $sha = [System.Security.Cryptography.SHA256]::Create()
        try {
            $lfHash = ([BitConverter]::ToString($sha.ComputeHash($bytes))).Replace('-', '').ToLowerInvariant()
        } finally {
            $sha.Dispose()
        }
    }
    Write-Warning 'VM wrapper /usr/local/bin/yesode-dev-ctl needs a one-time update to enable passwordless yesode-dev repo sync (repo-sha / sync-repo).'
    Write-Host "Run ONCE as operator 'filipe' (verifies exact SHA-256 before root install):" -ForegroundColor Cyan
    Write-Host "  scp `"$ctlPath`" filipe@${VmIp}:/tmp/yesode-dev-ctl.new; ssh filipe@${VmIp} `"set -e; sed -i 's/\r$//' /tmp/yesode-dev-ctl.new; echo '${lfHash}  /tmp/yesode-dev-ctl.new' | sha256sum -c -; sudo install -o root -g root -m 0755 /tmp/yesode-dev-ctl.new /usr/local/bin/yesode-dev-ctl; rm -f /tmp/yesode-dev-ctl.new`"" -ForegroundColor Cyan
}

function Invoke-SshBundleUpload([string]$RepoName, [string]$ObjFmt, [string]$HeadSha, [string]$Digest, [string]$BundlePath) {
    $argStr = (($common + @(
        '-T', '-i', "`"$keyPath`"", '-o', 'IdentitiesOnly=yes', '-o', 'BatchMode=yes',
        '-o', 'StrictHostKeyChecking=yes', '-o', 'ClearAllForwardings=yes',
        "yesode-dev@$VmIp",
        "`"sync-repo $RepoName $ObjFmt $HeadSha $Digest`""
    )) -join ' ')

    $psi = New-Object System.Diagnostics.ProcessStartInfo
    $psi.FileName = $sshBin
    $psi.Arguments = $argStr
    $psi.UseShellExecute = $false
    $psi.RedirectStandardInput = $true
    $psi.RedirectStandardOutput = $true
    $psi.RedirectStandardError = $true

    $proc = New-Object System.Diagnostics.Process
    $proc.StartInfo = $psi
    [void]$proc.Start()

    $stdoutTask = $proc.StandardOutput.ReadToEndAsync()
    $stderrTask = $proc.StandardError.ReadToEndAsync()

    $fs = [IO.File]::OpenRead($BundlePath)
    try {
        $fs.CopyTo($proc.StandardInput.BaseStream)
        $proc.StandardInput.BaseStream.Flush()
    } finally {
        $fs.Dispose()
        $proc.StandardInput.BaseStream.Close()
    }

    $proc.WaitForExit()
    $stdoutText = $stdoutTask.GetAwaiter().GetResult().Trim()
    $stderrText = $stderrTask.GetAwaiter().GetResult().Trim()
    if ($proc.ExitCode -ne 0) {
        $diag = Format-SanitizedDiagnostics -Lines ($stderrText -split "`r?`n")
        if ($diag.Count -gt 0) {
            foreach ($line in $diag) { Write-Host "  $line" -ForegroundColor Yellow }
        }
        throw "sync-repo '$RepoName' failed (exit $($proc.ExitCode))."
    }
    if ($stdoutText) { Write-Host "  $stdoutText" }
}

function Invoke-RepoSync {
    if (-not (Test-Path -LiteralPath $keyPath)) {
        throw "Dedicated key missing ($keyPath). Run -Action Setup -VmIp $VmIp first."
    }
    $stage = Join-Path $env:TEMP ('yesode-dev-sync-' + [guid]::NewGuid().ToString('N'))
    New-Item -ItemType Directory -Path $stage | Out-Null
    try {
        $repoSpecs = @(
            @{ Name = 'identity';  Path = (Join-Path $Repos 'identity');  ExpectedFmt = 'sha256' },
            @{ Name = 'messaging'; Path = (Join-Path $Repos 'messaging'); ExpectedFmt = 'sha256' },
            @{ Name = 'yesode';    Path = (Join-Path $Repos 'Yesod');     ExpectedFmt = 'sha1' }
        )

        # Probe wrapper capability first using repo-sha on yesode-dev (no sudo, no filipe, no password).
        $probePrevEap = $ErrorActionPreference
        $probeOut = @()
        $probeExit = 0
        try {
            $ErrorActionPreference = 'Continue'
            $probeOut = @(& $sshBin @common -T -i $keyPath -o IdentitiesOnly=yes -o BatchMode=yes -o StrictHostKeyChecking=yes -o ClearAllForwardings=yes "yesode-dev@$VmIp" 'repo-sha identity' 2>&1)
            $probeExit = $LASTEXITCODE
        } finally {
            $ErrorActionPreference = $probePrevEap
        }
        $probeText = ($probeOut | ForEach-Object { [string]$_ }) -join "`n"
        if ($probeExit -ne 0 -and $probeText -match 'Allowed commands:') {
            Show-WrapperUpgradeHint
            throw 'WRAPPER_UPGRADE_REQUIRED'
        }
        if ($probeExit -ne 0) {
            throw "Failed to probe remote repo-sha on yesode-dev (exit $probeExit): $probeText"
        }

        $syncedCount = 0
        $skippedCount = 0
        foreach ($spec in $repoSpecs) {
            $name = $spec.Name
            $dir = $spec.Path
            $objFmt = (& git.exe -C $dir rev-parse --show-object-format).Trim()
            if ($LASTEXITCODE -ne 0 -or $objFmt -ne $spec.ExpectedFmt) {
                throw "Unsupported or unexpected Git object format for $name ($objFmt != $($spec.ExpectedFmt))."
            }
            $sha = (& git.exe -C $dir rev-parse HEAD).Trim()
            if ($LASTEXITCODE -ne 0 -or ($objFmt -eq 'sha1' -and $sha -notmatch '^[a-f0-9]{40}$') -or ($objFmt -eq 'sha256' -and $sha -notmatch '^[a-f0-9]{64}$')) {
                throw "Invalid full HEAD SHA for $name ($objFmt): $sha"
            }

            $remoteSha = ((Invoke-DevCtl "repo-sha $name") -join '').Trim()
            if ($remoteSha -eq $sha) {
                Write-Host "[Yesode-Dev] [skip] $name already synced ($($sha.Substring(0, 12)))."
                $skippedCount++
                continue
            }

            Write-Host "[Yesode-Dev] Syncing $name ($objFmt $remoteSha -> $sha) via yesode-dev..."
            $bundlePath = Join-Path $stage "$name.bundle"
            & git.exe -C $dir bundle create $bundlePath HEAD
            if ($LASTEXITCODE -ne 0) { throw "git bundle failed for $name" }
            $digest = (Get-FileHash -LiteralPath $bundlePath -Algorithm SHA256).Hash.ToLowerInvariant()
            Invoke-SshBundleUpload -RepoName $name -ObjFmt $objFmt -HeadSha $sha -Digest $digest -BundlePath $bundlePath
            $syncedCount++
        }
        Write-Host "[Yesode-Dev] Sync complete (updated=$syncedCount, unchanged=$skippedCount, zero password/sudo)."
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
    'Down'            { Stop-LocalMailProcesses; Invoke-DevCtl 'down' | Out-Host }
    'StopMail'        { Stop-LocalMailProcesses; Invoke-DevCtl 'down' | Out-Host; Write-Host '[Yesode-Dev] Local Mail processes and VM stack stopped.' }
    'Status'          {
        Invoke-DevCtl 'status' | Out-Host
        $ports = @(5177, $HttpsPort, 18448, 18449, 18095)
        $listening = Get-NetTCPConnection -State Listen -LocalPort $ports -ErrorAction SilentlyContinue |
            Where-Object { $_.LocalAddress -eq '127.0.0.1' } |
            Select-Object LocalPort, OwningProcess | Sort-Object LocalPort
        Write-Host '=== windows local mail ==='
        if ($listening) {
            foreach ($row in $listening) { Write-Host "  [LISTEN] 127.0.0.1:$($row.LocalPort) (pid=$($row.OwningProcess))" }
        } else {
            Write-Host '  [DOWN] No local Mail listeners active.'
        }
    }
    'Reset'           { Invoke-DevCtl 'reset' | Out-Host; Ensure-VmCaExport -ImportTrust:$TrustCa }
    'Clean'           { Stop-LocalMailProcesses; Invoke-DevCtl 'clean' | Out-Host; Write-Host '[Yesode-Dev] Local processes stopped and VM disposable state cleaned.' }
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
            try {
                Invoke-RepoSync
            } catch {
                if ($_.Exception.Message -eq 'WRAPPER_UPGRADE_REQUIRED') {
                    Write-Warning 'Continuing with already-synced VM repos. Run the one-time sudo install above to enable automatic yesode-dev sync.'
                } else {
                    throw
                }
            }
        }
        $statusText = (Invoke-DevCtl 'status') -join "`n"
        if ($statusText -match '\[DOWN\]' -or $statusText -notmatch 'yesode_dev-postgres-1') {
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
        $bridgeSecret = ((Invoke-DevCtl 'bridge-secret') -join '').Trim()
        if ($bridgeSecret.Length -lt 32) {
            throw 'Invalid bridge secret received from VM.'
        }

        Stop-LocalMailProcesses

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
        $vite = $null
        $mailOrigin = "https://mail.yesode.test:$HttpsPort"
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
            $viteEntry = Join-Path $yesodRoot 'node_modules\vite\bin\vite.js'
            if (Test-Path -LiteralPath $viteEntry) {
                $vite = Start-Process -FilePath node -ArgumentList @($viteEntry, '--host', '127.0.0.1', '--port', '5177', '--clearScreen', 'false') -WorkingDirectory (Join-Path $yesodRoot 'apps\mail') -PassThru -NoNewWindow
            } else {
                $vite = Start-Process -FilePath 'cmd.exe' -ArgumentList @('/c', 'pnpm', '--filter', '@yesode/mail', 'run', 'dev', '--clearScreen', 'false') -WorkingDirectory $yesodRoot -PassThru -NoNewWindow
            }
            $pidObj = @{ tunnelPid = $tunnel.Id; routerPid = $router.Id; vitePid = $vite.Id } | ConvertTo-Json
            [IO.File]::WriteAllText($localPidsPath, $pidObj, (New-Object System.Text.UTF8Encoding($false)))

            if (-not (Wait-LocalMailReady -Origin $mailOrigin -CaFile $mailCaCert -Attempts 40)) {
                throw "Yesode Mail did not become ready at $mailOrigin/api/auth/session."
            }

            Write-Host ''
            Write-Host '================================================================' -ForegroundColor Green
            Write-Host "  Yesode Mail (OFFICIAL):  $mailOrigin" -ForegroundColor Green
            Write-Host "  Identity Account UI:     https://identity.yesode.test:$HttpsPort" -ForegroundColor Cyan
            Write-Host "  Dev Inbox (simulated):   https://inbox.yesode.test:$HttpsPort" -ForegroundColor Cyan
            Write-Host "  Invites file:            $invitesPath" -ForegroundColor Gray
            Write-Host "  (Direct port 5177 redirects automatically to :$HttpsPort)" -ForegroundColor Gray
            Write-Host '================================================================' -ForegroundColor Green
            Write-Host ''

            if (-not $NoOpen) {
                Start-Process $mailOrigin | Out-Null
            }
            Wait-Process -Id $vite.Id
        } finally {
            if ($vite -and -not $vite.HasExited) { Stop-Process -Id $vite.Id -Force -ErrorAction SilentlyContinue }
            if ($router -and -not $router.HasExited) { Stop-Process -Id $router.Id -Force -ErrorAction SilentlyContinue }
            if ($tunnel -and -not $tunnel.HasExited) { Stop-Process -Id $tunnel.Id -Force -ErrorAction SilentlyContinue }
            Remove-Item -LiteralPath $localPidsPath -Force -ErrorAction SilentlyContinue
        }
    }
}
