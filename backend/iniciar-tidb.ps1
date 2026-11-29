<#
.SYNOPSIS
  Inicia a API do CodeCK no perfil tidb usando credenciais criptografadas para o usuário atual do Windows.

.DESCRIPTION
  Na primeira execução (ou com -Configurar) pede host, porta, banco, usuário e senha do TiDB Cloud e grava em
  backend\.tidb-credenciais.clixml com Export-Clixml (a senha fica protegida pelo DPAPI: só este usuário, nesta
  máquina, consegue ler). O arquivo é ignorado pelo Git. Depois exporta as variáveis CODECK_DB_* e sobe a API.

.EXAMPLE
  .\backend\iniciar-tidb.ps1 -Port 18085
  .\backend\iniciar-tidb.ps1 -Configurar
#>
param(
  [int]$Port = 8080,
  [switch]$Configurar
)
$ErrorActionPreference = 'Stop'
$backend = Split-Path -Parent $MyInvocation.MyCommand.Path
$arquivo = Join-Path $backend '.tidb-credenciais.clixml'

if ($Configurar -or -not (Test-Path $arquivo)) {
  Write-Host 'Configuração do TiDB Cloud (fica criptografada para este usuário do Windows).'
  $cfg = [pscustomobject]@{
    Host     = Read-Host 'Host (ex.: gateway01.us-east-1.prod.aws.tidbcloud.com)'
    Port     = (Read-Host 'Porta [4000]')
    Database = (Read-Host 'Banco [codeck]')
    User     = Read-Host 'Usuário (ex.: xxxx.root)'
    Password = Read-Host 'Senha' -AsSecureString
  }
  if (-not $cfg.Port) { $cfg.Port = '4000' }
  if (-not $cfg.Database) { $cfg.Database = 'codeck' }
  $cfg | Export-Clixml -Path $arquivo
  Write-Host "Credenciais salvas em $arquivo"
}

$cfg = Import-Clixml -Path $arquivo
$senha = [Runtime.InteropServices.Marshal]::PtrToStringBSTR([Runtime.InteropServices.Marshal]::SecureStringToBSTR($cfg.Password))
$env:SPRING_PROFILES_ACTIVE = 'tidb'
$env:CODECK_DB_HOST = $cfg.Host
$env:CODECK_DB_PORT = $cfg.Port
$env:CODECK_DB_NAME = $cfg.Database
$env:CODECK_DB_USER = $cfg.User
$env:CODECK_DB_PASSWORD = $senha
$env:PORT = "$Port"
if (-not $env:CODECK_PUBLIC_URL) { $env:CODECK_PUBLIC_URL = 'http://127.0.0.1:5173' }

Write-Host "Iniciando a API (perfil tidb) na porta $Port. Swagger: http://127.0.0.1:$Port/swagger-ui.html"
Push-Location $backend
try { & .\mvnw.cmd -q spring-boot:run } finally { Pop-Location; Remove-Item Env:CODECK_DB_PASSWORD -ErrorAction SilentlyContinue }
