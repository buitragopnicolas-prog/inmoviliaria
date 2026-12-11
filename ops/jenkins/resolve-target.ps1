param([Parameter(Mandatory)][ValidateSet('dev','prod')][string]$Target)
$ErrorActionPreference = 'Stop'
$addresses = @{}
foreach ($stage in 'dev','prod') {
    $hostValue = [Environment]::GetEnvironmentVariable("JB_" + $stage.ToUpperInvariant() + "_VPS_HOST")
    if ([string]::IsNullOrWhiteSpace($hostValue)) { throw "Falta el destino dedicado para $stage." }
    if ([Uri]::CheckHostName($hostValue) -notin @('Dns','IPv4','IPv6')) { throw "Host incorrecto para $stage." }
    $addresses[$stage] = @([Net.Dns]::GetHostAddresses($hostValue) | ForEach-Object { $_.MapToIPv6().ToString() })
    if (!$addresses[$stage].Count) { throw "Sin destino verificable para $stage." }
}
if (@($addresses.dev | Where-Object { $_ -in $addresses.prod }).Count) { throw 'DEV y producción apuntan al mismo servidor.' }
[Environment]::GetEnvironmentVariable("JB_" + $Target.ToUpperInvariant() + "_VPS_HOST")
