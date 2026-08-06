@echo off
echo 🔧 Installing dependencies...
pip install --upgrade pip
pip install -r requirements.txt

echo 📁 Creating directories...
mkdir logs 2>nul
mkdir load_cache 2>nul
mkdir articles 2>nul

echo 📦 Installing frontend dependencies...
cd dashboard
call npm install
cd ..

echo 🐋 bringing the images !!
docker pull rabbitmq:3-management
docker pull postgres:16-alpine
echo.
echo ✅ Setup complete!
echo.
echo 📝 Next steps:
echo   - Run: run.bat
echo   - Or set up cron: python scripts\setup_cron.py
pause