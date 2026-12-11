[CmdletBinding()]
param(
    [string]$Java = (Get-Command java.exe -ErrorAction SilentlyContinue).Source,
    [ValidateSet('main','codex/jenkins-local')][string]$CheckRef = 'main'
)
$ErrorActionPreference = 'Stop'
if (!$Java) { $Java = Join-Path $env:ProgramFiles 'Android\Android Studio\jbr\bin\java.exe' }
if (!(Test-Path -LiteralPath $Java)) { throw 'Indica la ruta a Java 21 o 25 con -Java.' }
$gitDir = Split-Path (Get-Command git.exe -ErrorAction Stop).Source
$root = Join-Path $env:LOCALAPPDATA 'JB\jenkins'
$null = New-Item -ItemType Directory -Force $root
$sid = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
icacls.exe $root /inheritance:r /grant:r ("*"+$sid+":(OI)(CI)F") "*S-1-5-18:(OI)(CI)F" | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'No se pudo proteger el directorio local de Jenkins.' }
$version = '2.580.3'
$digest = '39f69dbd41d78b050183684f81e2eb581bf032ed1c529e5d8fa8884b5fd062e2'
$war = Join-Path $root 'jenkins.war'
if (!(Test-Path $war) -or (Get-FileHash $war).Hash -ne $digest) {
    $download = Join-Path $root 'download.war'
    if (!(Test-Path $download) -or (Get-FileHash $download).Hash -ne $digest) {
        Invoke-WebRequest -UseBasicParsing -Uri "https://get.jenkins.io/war-stable/$version/jenkins.war" -OutFile $download
    }
    if ((Get-FileHash $download).Hash -ne $digest) { throw 'La suma de Jenkins WAR no coincide.' }
    Move-Item -LiteralPath $download -Destination $war -Force
}
$adminFile = Join-Path $root 'admin-password.txt'
if (!(Test-Path $adminFile)) {
    $bytes = New-Object byte[] 36
    $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
    try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
    [IO.File]::WriteAllText($adminFile, [Convert]::ToBase64String($bytes))
}
$initDir = Join-Path $root 'home\init.groovy.d'
$null = New-Item -ItemType Directory -Force $initDir,(Join-Path $root 'agent')
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'jobs.groovy') -Destination (Join-Path $initDir 'jb.groovy')
foreach ($file in 'dispatch.ps1','resolve-target.ps1','start.ps1') {
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot $file) -Destination (Join-Path $root $file)
}
$operator = Join-Path $root 'ops/jenkins'
$null = New-Item -ItemType Directory -Force $operator,(Join-Path $root 'scripts')
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'local-release.mjs') -Destination $operator
Copy-Item -LiteralPath (Join-Path $PSScriptRoot '../../scripts/sonar-gate.mjs') -Destination (Join-Path $root 'scripts')
@{java=$Java; gitDir=$gitDir; checkRef=$CheckRef} | ConvertTo-Json | Set-Content -Encoding UTF8 (Join-Path $root 'settings.json')
$launcher = Join-Path $root 'start.ps1'
$psExe = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
$launchArgs = '-NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy RemoteSigned -File "' + $launcher + '"'
$linkPath = Join-Path ([Environment]::GetFolderPath('Startup')) 'JB Jenkins local.lnk'
$link = (New-Object -ComObject WScript.Shell).CreateShortcut($linkPath)
$link.TargetPath = $psExe
$link.Arguments = $launchArgs
$link.WorkingDirectory = $root
$link.WindowStyle = 7
$link.Save()
Start-Process -FilePath $psExe -ArgumentList $launchArgs -WorkingDirectory $root -WindowStyle Hidden
Write-Output "Jenkins local: http://127.0.0.1:8181/ | Usuario: jb-admin | Acceso: $adminFile"
