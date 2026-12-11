param([string]$Case)
$ErrorActionPreference = 'Stop'
if ($Case) {
    $env:JB_CHECK_REF = 'main'
    $env:DESTINO = 'dev'
    $env:SHA = 'a' * 40
    function git { $global:LASTEXITCODE = 0; 'password=synthetic' }
    function Start-Sleep { }
    function Invoke-RestMethod($Method, $Uri, $Headers, $Body, $TimeoutSec, $ContentType) {
        $url = [string]$Uri
        if ($url -like '*/git/ref/heads/main') { return @{object=@{sha=('a'*40)}} }
        if ($url -like '*/contents/.github/workflows/jenkins-check.yml?ref=main') { return @{type='file'} }
        if ($url -like '*/actions/variables/JB_DEV_VPS_HOST') { return @{value='192.0.2.1'} }
        if ($url -like '*/actions/variables/JB_PROD_VPS_HOST') {
            if ($Case -eq 'same-host') { return @{value='192.0.2.1'} }
            return @{value='192.0.2.2'}
        }
        if ($url -like '*/actions/workflows/pipeline.yml/dispatches' -and $Method -eq 'Post') {
            $request = $Body | ConvertFrom-Json
            if ($request.ref -ne 'main' -or $request.inputs.sha -ne ('a'*40) -or !$request.return_run_details) { throw 'Solicitud incorrecta.' }
            if ($Case -eq 'check') {
                if ($request.inputs.target -ne 'check') { throw 'Destino incorrecto.' }
            } elseif ($request.inputs.target -ne 'dev') { throw 'Destino incorrecto.' }
            [Console]::WriteLine('DISPATCH')
            return @{workflow_run_id=42}
        }
        if ($url -like '*/actions/runs/42') {
            if ($Case -eq 'failed') { return @{status='completed'; conclusion='failure'} }
            return @{status='completed'; conclusion='success'}
        }
        throw 'Solicitud inesperada.'
    }
    if ($Case -eq 'invalid-sha') { $env:SHA = 'HEAD' }
    $mode = if ($Case -eq 'check') { 'check' } else { 'deploy' }
    & (Join-Path $PSScriptRoot 'dispatch.ps1') -Mode $mode
    exit $LASTEXITCODE
}
foreach ($file in Get-ChildItem $PSScriptRoot -Filter '*.ps1') {
    $tokens = $null
    $errors = $null
    $null = [Management.Automation.Language.Parser]::ParseFile($file.FullName,[ref]$tokens,[ref]$errors)
    if ($errors) { throw "Sintaxis inválida en $($file.Name): $errors" }
}
$psExe = (Get-Process -Id $PID).Path
foreach ($scenario in 'check','deploy','failed','same-host','invalid-sha') {
    $previous = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try { $lines = & $psExe -NoProfile -ExecutionPolicy RemoteSigned -File $PSCommandPath -Case $scenario 2>&1; $code = $LASTEXITCODE }
    finally { $ErrorActionPreference = $previous }
    $expectedSuccess = $scenario -in @('check','deploy')
    $expectedPost = $scenario -in @('check','deploy','failed')
    if (($code -eq 0) -ne $expectedSuccess -or ($lines -contains 'DISPATCH') -ne $expectedPost) {
        throw "Resultado incorrecto para $scenario (exit $code): $lines"
    }
    Write-Output "OK $scenario"
}
exit 0
