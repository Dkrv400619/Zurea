param(
    [switch]$Build
)

$ErrorActionPreference = "Stop"

# Copie este arquivo para deploy.ps1 (ignorado pelo Git) e preencha com os dados do seu servidor:
$ServerUser = "SEU_USUARIO"
$ServerHost = "IP_DO_SERVIDOR"
$RemoteDir  = "~/apps/Zurea"
$PublicUrl  = "https://zurea.seudominio.com"
$Archive    = "zurea-update.tar.gz"

Set-Location $PSScriptRoot

if ($Build) {
    Write-Host "[1/4] Compilando frontend e backend..." -ForegroundColor Cyan
    npm run build:all
    if ($LASTEXITCODE -ne 0) { throw "Falha ao compilar o projeto." }
}

if (-not (Test-Path "dist") -or -not (Test-Path "server\dist")) {
    throw "Pastas 'dist' ou 'server\dist' não encontradas. Compile antes ou rode: .\deploy.ps1 -Build"
}

try {
    Write-Host "[2/4] Compactando arquivos de atualização..." -ForegroundColor Cyan
    if (Test-Path $Archive) { Remove-Item $Archive -Force }

    tar -czf $Archive dist server/dist src server/src package.json server/package.json
    if ($LASTEXITCODE -ne 0) { throw "Erro ao criar o arquivo $Archive." }

    Write-Host "[3/4] Enviando pacote para $ServerUser@$ServerHost..." -ForegroundColor Cyan
    scp $Archive "${ServerUser}@${ServerHost}:${RemoteDir}/"
    if ($LASTEXITCODE -ne 0) { throw "Falha no envio via SCP. Verifique a conectividade SSH." }

    Write-Host "[4/4] Extraindo e reiniciando zurea.service no servidor..." -ForegroundColor Cyan
    $RemoteCmd = "cd $RemoteDir && tar -xzf $Archive && rm -f $Archive && sudo systemctl restart zurea && sleep 1 && curl -fsS http://127.0.0.1:8080/api/health"
    ssh -t "${ServerUser}@${ServerHost}" $RemoteCmd
    if ($LASTEXITCODE -ne 0) { throw "Falha ao reiniciar ou validar o serviço." }

    Write-Host "`nDeploy concluído com sucesso! Acesse: $PublicUrl" -ForegroundColor Green
}
finally {
    if (Test-Path $Archive) {
        Remove-Item $Archive -Force
    }
}
