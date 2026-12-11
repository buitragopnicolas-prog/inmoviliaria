$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$settings = Get-Content -Raw (Join-Path $root 'settings.json') | ConvertFrom-Json
$env:JB_JENKINS_ROOT = $root
$env:JENKINS_HOME = Join-Path $root 'home'
$env:JB_CHECK_REF = $settings.checkRef
$env:Path = $settings.gitDir + ';' + $env:Path
$mutex = New-Object Threading.Mutex($false, 'Local\JB-Jenkins-Supervisor')
if (!$mutex.WaitOne(0)) { exit 0 }
$controller = $null
$agent = $null
try {
    if (Get-NetTCPConnection -LocalPort 8181 -State Listen -ErrorAction SilentlyContinue) {
        throw 'Otro proceso ocupa el puerto local 8181.'
    }
    function Start-Java([string[]]$Arguments, [string]$LogName) {
        Start-Process -FilePath $settings.java -WorkingDirectory $root -ArgumentList $Arguments -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $root "$LogName.out.log") -RedirectStandardError (Join-Path $root "$LogName.err.log")
    }
    $controller = Start-Java @('-Xms128m','-Xmx640m','-Djenkins.install.runSetupWizard=false','-jar','jenkins.war','--httpListenAddress=127.0.0.1','--httpPort=8181') 'controller'
    $ready = $false
    for ($i=0; $i -lt 180 -and !$controller.HasExited; $i++) {
        try {
            if ((Test-Path (Join-Path $root 'agent-secret.txt')) -and (Invoke-WebRequest 'http://127.0.0.1:8181/login' -UseBasicParsing -TimeoutSec 2).StatusCode -eq 200) { $ready=$true; break }
        } catch { }
        Start-Sleep 1
    }
    if (!$ready) { throw 'Jenkins no completó el arranque. Revisa controller.err.log.' }
    Invoke-WebRequest -UseBasicParsing 'http://127.0.0.1:8181/jnlpJars/agent.jar' -OutFile (Join-Path $root 'agent.jar')
    while (!$controller.HasExited) {
        $agent = Start-Java @('-Xmx192m','-jar','agent.jar','-url','http://127.0.0.1:8181/','-name','jb-orquestador','-secret','@agent-secret.txt','-webSocket','-workDir','agent') 'agent'
        while (!$agent.HasExited -and !$controller.HasExited) { Start-Sleep 3 }
        if (!$controller.HasExited) { Start-Sleep 5 }
    }
} catch {
    Add-Content (Join-Path $root 'start-error.log') ("{0:u} {1}" -f (Get-Date), $_.Exception.Message)
    throw
} finally {
    foreach ($child in @($agent,$controller)) {
        if ($child -and !$child.HasExited) { $child.Kill() }
    }
    $mutex.ReleaseMutex()
    $mutex.Dispose()
}
