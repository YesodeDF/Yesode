# Yesode integrated dev bridge (Windows PowerShell 5.1+).
# Uses dedicated isolated SSH key ~/.ssh/yesode-dev-vm for user `yesode-dev` on yesode-ci-local-01.
# Never modifies or widens ~/.ssh/yesode-antigravity-ci (yesode-runner).
[CmdletBinding()]
param(
    [ValidateSet('Setup','Sync','Up','Down','Status','Reset','Clean','Restart','Logs','Invites','Identities','GrantSocial','StartMail')]
    [string]$Action = 'Status',
    [string]$VmIp = '',
    [string]$Service = '',
    [switch]$Rebuild,
    [switch]$TrustCa,
    [string]$FilipeSub = '',
    [string]$DaviSub = '',
    [int]$HttpsPort = 8443,
    [string]$Repos = 'D:\Repos'
)
$ErrorActionPreference = 'Stop'

$sshBin = Join-Path $env:WINDIR 'System32\OpenSSH\ssh.exe'
$scpBin = Join-Path $env:WINDIR 'System32\OpenSSH\scp.exe'
$keygenBin = Join-Path $env:WINDIR 'System32\OpenSSH\ssh-keygen.exe'
$keyPath = Join-Path $env:USERPROFILE '.ssh\yesode-dev-vm'
$localState = Join-Path $env:LOCALAPPDATA 'yesode-dev'
$configPath = Join-Path $localState 'vm-ip.txt'
$caPath = Join-Path $localState 'internal-ca.crt'
$invitesPath = Join-Path $localState 'invites.json'
$common = @('-o','ForwardAgent=no','-o','ConnectTimeout=10','-o','ServerAliveInterval=20','-o','ServerAliveCountMax=6')

New-Item -ItemType Directory -Force -Path $localState | Out-Null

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

function Invoke-DevCtl([string]$RemoteCmd) {
    if (-not (Test-Path -LiteralPath $keyPath)) {
        throw "Dedicated key missing ($keyPath). Run -Action Setup -VmIp $VmIp first."
    }
    $out = & $sshBin @common -T -i $keyPath -o IdentitiesOnly=yes -o BatchMode=yes -o StrictHostKeyChecking=yes -o ClearAllForwardings=yes "yesode-dev@$VmIp" $RemoteCmd
    if ($LASTEXITCODE -ne 0) {
        throw "yesode-dev-ctl '$RemoteCmd' failed (exit $LASTEXITCODE)."
    }
    return $out
}

function Ensure-CaExport([switch]$ImportTrust) {
    $caText = Invoke-DevCtl 'export-ca'
    [IO.File]::WriteAllText($caPath, ($caText -join "`n") + "`n", [Text.Encoding]::ASCII)
    Write-Host "[Yesode-Dev] Saved dev CA to $caPath"
    if ($ImportTrust) {
        certutil -user -addstore Root $caPath | Out-Host
        Write-Host '[Yesode-Dev] Dev CA imported into CurrentUser Root trust store.'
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
    'Sync' {
        $stage = Join-Path $env:TEMP ('yesode-dev-sync-' + [guid]::NewGuid().ToString('N'))
        New-Item -ItemType Directory -Path $stage | Out-Null
        try {
            $repoMap = @{
                identity  = (Join-Path $Repos 'identity')
                messaging = (Join-Path $Repos 'messaging')
                yesode    = (Join-Path $Repos 'Yesod')
            }
            foreach ($name in $repoMap.Keys) {
                $dir = $repoMap[$name]
                $sha = (& git.exe -C $dir rev-parse HEAD).Trim()
                Write-Host "[Yesode-Dev] Bundling $name ($sha)..."
                & git.exe -C $dir bundle create (Join-Path $stage "$name.bundle") HEAD
                if ($LASTEXITCODE -ne 0) { throw "git bundle failed for $name" }
            }
            $dirName = Split-Path -Leaf $stage
            & $scpBin @common -r $stage "filipe@${VmIp}:/home/filipe/"
            if ($LASTEXITCODE -ne 0) { throw 'SCP bundles failed.' }
            $syncCmd = "set -e; for r in identity messaging yesode; do sudo -u yesode-dev bash -c 'mkdir -p /srv/yesode-dev/repos/'`$r'; if [ ! -d /srv/yesode-dev/repos/'`$r'/.git ]; then git init /srv/yesode-dev/repos/'`$r'; fi; git -C /srv/yesode-dev/repos/'`$r' fetch --force /home/filipe/$dirName/'`$r'.bundle HEAD; git -C /srv/yesode-dev/repos/'`$r' checkout --force --detach FETCH_HEAD'; done; rm -rf -- /home/filipe/$dirName"
            & $sshBin @common -tt "filipe@$VmIp" $syncCmd
            if ($LASTEXITCODE -ne 0) { throw 'Sync onto yesode-dev failed.' }
            Write-Host '[Yesode-Dev] All three repos synced to /srv/yesode-dev/repos.'
        } finally {
            Remove-Item -LiteralPath $stage -Recurse -Force -ErrorAction SilentlyContinue
        }
    }
    'Up'         { Invoke-DevCtl 'up' | Out-Host; Ensure-CaExport -ImportTrust:$TrustCa }
    'Down'       { Invoke-DevCtl 'down' | Out-Host }
    'Status'     { Invoke-DevCtl 'status' | Out-Host }
    'Reset'      { Invoke-DevCtl 'reset' | Out-Host; Ensure-CaExport -ImportTrust:$TrustCa }
    'Clean'      { Invoke-DevCtl 'clean' | Out-Host }
    'Invites'    { $json = Invoke-DevCtl 'invites'; [IO.File]::WriteAllText($invitesPath, ($json -join "`n") + "`n", [Text.Encoding]::UTF8); Write-Host "[Yesode-Dev] Saved invites to $invitesPath" }
    'Identities' { Invoke-DevCtl 'identities' | Out-Host }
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
        Ensure-CaExport -ImportTrust:$TrustCa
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
            $env:NODE_EXTRA_CA_CERTS = $caPath
            $router = Start-Process -FilePath node -ArgumentList (Join-Path $yesodRoot 'scripts\dev-vm\local-https-router.mjs') -PassThru -NoNewWindow
            Write-Host "[Yesode-Dev] Mail:     https://mail.yesode.test:$HttpsPort"
            Write-Host "[Yesode-Dev] Identity: https://identity.yesode.test:$HttpsPort"
            Write-Host "[Yesode-Dev] Inbox:    https://inbox.yesode.test:$HttpsPort"
            Set-Location $yesodRoot
            pnpm --filter @yesode/mail run dev
        } finally {
            if ($router -and -not $router.HasExited) { Stop-Process -Id $router.Id -Force }
            if ($tunnel -and -not $tunnel.HasExited) { Stop-Process -Id $tunnel.Id -Force }
        }
    }
}
