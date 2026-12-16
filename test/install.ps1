# DOMINION - Windows PowerShell 5.1 installer (no native compilation needed)
$ErrorActionPreference = 'Stop'
$v = [int](node -p "process.versions.node.split('.')[0]")
if ($v -lt 22) { throw "Node.js 22 veya üstü gerekli (sende: $(node -v))" }
npm install
Write-Host "Kurulum tamam. Baslatmak icin: npm start" -ForegroundColor Green
