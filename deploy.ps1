param(
    [switch]$Build
)

$ErrorActionPreference = "Stop"

$ServerUser = "zurea"
$ServerHost = "100.109.50.74"
$RemoteDir  = "~/apps/Zurea"
$Archive    = "zurea-update.tar.gz"

Set-Location $PSScriptRoot

if ($Build) {
    Write-Host "[1/4] Compilando frontend e backend..." -ForegroundColor Cyan
    npm run build
    if ($LASTEXITCODE -ne 0) { throw "Falha ao compilar o frontend." }

    Push-Location server
    npm run build
    $serverExit = $LASTEXITCODE
    Pop-Location
    if ($serverExit -ne 0) { throw "Falha ao compilar o backend." }
}

if (-not (Test-Path "dist") -or -not (Test-Path "server\dist")) {
    throw "Pastas 'dist' ou 'server\dist' não encontradas. Compile antes ou rode: .\deploy.ps1 -Build"
}

try {
    Write-Host "[2/4] Compactando arquivos de atualização..." -ForegroundColor Cyan
    if (Test-Path $Archive) { Remove-Item $Archive -Force }

    tar -czf $Archive dist server/dist src server/src package.json server/package.json server/package-lock.json
    if ($LASTEXITCODE -ne 0) { throw "Erro ao criar o arquivo $Archive." }

    Write-Host "[3/4] Enviando pacote para $ServerUser@$ServerHost..." -ForegroundColor Cyan
    scp $Archive "${ServerUser}@${ServerHost}:${RemoteDir}/"
    if ($LASTEXITCODE -ne 0) { throw "Falha no envio via SCP. Verifique se o Tailscale está conectado." }

    Write-Host "[4/4] Extraindo, instalando dependências e reiniciando zurea.service no Debian..." -ForegroundColor Cyan
    $RemoteCmd = "cd $RemoteDir && tar -xzf $Archive && rm -f $Archive && npm --prefix server install --omit=dev --no-audit --no-fund && sudo systemctl restart zurea && sleep 2 && (curl -fsS http://127.0.0.1:8080/api/health || (echo '--- LOGS ZUREA ---' && sudo journalctl -u zurea -n 25 --no-pager && exit 1))"
    ssh -t "${ServerUser}@${ServerHost}" $RemoteCmd
    if ($LASTEXITCODE -ne 0) { throw "Falha ao reiniciar ou validar o serviço no Debian." }

    Write-Host "`nDeploy concluído com sucesso! Acesse: https://debian.tail41fab6.ts.net" -ForegroundColor Green
}
finally {
    if (Test-Path $Archive) {
        Remove-Item $Archive -Force
    }
}