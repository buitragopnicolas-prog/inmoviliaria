[CmdletBinding()]
param(
    [Parameter(Mandatory)][ValidateSet('check', 'deploy')][string]$Mode
)
$ErrorActionPreference = 'Stop'
$repo = 'buitragopnicolas-prog/inmoviliaria'
$api = "https://api.github.com/repos/$repo"
$ref = 'main'
if ($Mode -eq 'check') {
    $target = 'check'
    if ($env:JB_CHECK_REF) { $ref = $env:JB_CHECK_REF }
    if ($ref -notin @('main', 'codex/jenkins-local')) { throw 'Rama de prueba desconocida.' }
} else {
    $target = $env:DESTINO
    if ($target -cnotin @('dev', 'prod')) { throw 'Elige dev o prod.' }
    if ($env:SHA -cnotmatch '^[0-9a-f]{40}$') { throw 'Se requiere un SHA completo.' }
}
$headers = @{
    Accept = 'application/vnd.github+json'
    'X-GitHub-Api-Version' = '2026-03-10'
    'User-Agent' = 'JB-Jenkins-Local'
}
$env:GCM_INTERACTIVE = 'Never'
$env:GIT_TERMINAL_PROMPT = '0'
# Use the operator's persisted Git configuration in a noninteractive agent.
$env:GIT_CONFIG_COUNT = '0'
$auth = ("protocol=https" + [char]10 + "host=github.com" + [char]10 + "path=$repo.git" + [char]10 + [char]10) | git credential fill
if ($LASTEXITCODE -ne 0) { throw 'Falta el acceso de Git para este repositorio en Windows.' }
$password = $auth | Where-Object { $_ -like 'password=*' } | Select-Object -First 1
if (!$password) { throw 'El gestor de Git no devolvió una credencial.' }
$headers.Authorization = 'Bearer ' + $password.Substring(9)
$localMode = Test-Path -LiteralPath (Join-Path $PSScriptRoot 'local-promotion.json')
function Get-GitHub([string]$path) {
    Invoke-RestMethod -Uri "$api/$path" -Headers $headers -TimeoutSec 30
}
$head = (Get-GitHub "git/ref/heads/$ref").object.sha
if ($Mode -eq 'check') {
    $sha = $head
} else {
    $sha = $env:SHA
    # Only commit history already reachable from main may be promoted.
    if ($sha -ne $head -and (Get-GitHub "compare/$sha...$head").status -ne 'ahead') {
        throw 'El commit no pertenece al historial de main.'
    }
    # The previous DEV VPS is reserved exclusively for production.
    $null = Get-GitHub 'contents/.github/workflows/jenkins-check.yml?ref=main'
    if ($localMode) {
        if ($head -cne $sha) { throw 'Esta promoción exige el commit actual de main.' }
        $env:GH_TOKEN = $password.Substring(9)
        $env:GH_PROMPT_DISABLED = '1'
        if ($target -eq 'dev') {
            & node (Join-Path $PSScriptRoot 'ops/jenkins/local-release.mjs') dev $sha
            exit $LASTEXITCODE
        }
        $target = 'prod-local'
    } else {
        $env:JB_DEV_VPS_HOST = (Get-GitHub 'actions/variables/JB_DEV_VPS_HOST').value
        $env:JB_PROD_VPS_HOST = (Get-GitHub 'actions/variables/JB_PROD_VPS_HOST').value
        $null = & (Join-Path $PSScriptRoot 'resolve-target.ps1') -Target $target
    }
}
$payload = @{ref=$ref; inputs=@{target=$target; sha=$sha}; return_run_details=$true} | ConvertTo-Json -Compress
# Never retry a POST: the dispatch may already have been accepted.
$run = Invoke-RestMethod -Method Post -Uri "$api/actions/workflows/pipeline.yml/dispatches" -Headers $headers -ContentType 'application/json' -Body $payload -TimeoutSec 30
$id = [string]$run.workflow_run_id
if ($id -notmatch '^[1-9][0-9]*$') { throw 'GitHub no confirmó el ID. Revisa Actions antes de volver a solicitar el despliegue.' }
Write-Output "GitHub Actions: https://github.com/$repo/actions/runs/$id"
Write-Output "Solicitud: $target / $sha"
$deadline = [DateTime]::UtcNow.AddHours(3)
$failures = 0
$sent = $false
do {
    try {
        $status = Get-GitHub "actions/runs/$id"
        $failures = 0
    } catch {
        if (++$failures -ge 5) { throw }
        Start-Sleep -Seconds 10
        continue
    }
    if ($target -eq 'prod-local' -and !$sent -and $status.status -eq 'in_progress') {
        $attempt = [string]$status.run_attempt
        $jobs = (Get-GitHub "actions/runs/$id/attempts/$attempt/jobs?per_page=100").jobs
        if ($jobs | Where-Object { $_.name -ceq 'Publicar desde Jenkins local' -and $_.status -eq 'in_progress' }) {
            $sent = $true
            & node (Join-Path $PSScriptRoot 'ops/jenkins/local-release.mjs') prod $sha $id $attempt
            if ($LASTEXITCODE -ne 0) { throw 'El VPS no completó la publicación. Revisar la ejecución antes de reintentar.' }
        }
    }
    if ($status.status -eq 'completed') {
        if ($status.conclusion -ne 'success') { throw "GitHub terminó con resultado $($status.conclusion)." }
        if ($target -eq 'prod-local' -and !$sent) { throw 'La ejecución terminó sin entregar esa versión al VPS.' }
        Write-Output "GitHub completó la ejecución $id correctamente."
        exit 0
    }
    Start-Sleep -Seconds 10
} while ([DateTime]::UtcNow -lt $deadline)
throw "Tiempo de espera agotado. Consulta la ejecución $id en GitHub."
