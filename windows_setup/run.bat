@echo off
echo 🚀 Starting servers...
echo 🌐 Backend: http://localhost:8000
echo 🎨 Frontend: http://localhost:5173
echo 📚 API Docs: http://localhost:8000/docs
echo Press Ctrl+C to stop each server
echo.

echo Starting backend...
start "Backend" cmd /k "uvicorn server:app --host 0.0.0.0 --port 8000 --reload"

echo Starting frontend...
cd dashboard
start "Frontend" cmd /k "npm run dev"
cd ..

echo.
echo ✅ Servers started in separate windows!
echo Close each window to stop the servers.
pause