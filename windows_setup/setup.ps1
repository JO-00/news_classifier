# setup.ps1

Write-Host "🔧 Installing dependencies..." -ForegroundColor Cyan
pip install --upgrade pip
pip install -r requirements.txt

Write-Host "`n📁 Creating directories..." -ForegroundColor Cyan
New-Item -ItemType Directory -Force -Path logs | Out-Null
New-Item -ItemType Directory -Force -Path load_cache | Out-Null
New-Item -ItemType Directory -Force -Path articles | Out-Null

Write-Host "`n📦 Installing frontend dependencies..." -ForegroundColor Cyan
Set-Location dashboard
npm install
Set-Location ..

Write-Host "`n🐋 Bringing the images !!" -ForegroundColor Cyan
docker pull rabbitmq:3-management
docker pull postgres:16-alpine

Write-Host "`n✅ Setup complete!" -ForegroundColor Green
Write-Host "`n📝 Next steps:"
Write-Host "  - Run: run.bat"
Write-Host "  - Or set up cron: python scripts\setup_cron.py"

Read-Host "`nPress Enter to exit"