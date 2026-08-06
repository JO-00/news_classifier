@echo off
echo 🚀 Starting servers...
echo 📦 POSTGRES DB : http://localhost:5432
echo 🐰 RABBITMQ : http://localhost:5672
echo 🌐 Backend: http://localhost:8000
echo ⛏️ Scraper
echo 🎨 Frontend: http://localhost:5173
echo 📚 API Docs: http://localhost:8000/docs



echo Starting RABBITMQ

docker run -p 5672:5672 -p 15672:15672 -d --name rabbit_cont rabbitmq:3-management


:wait_rabbit
echo Waiting for RabbitMQ...

docker exec rabbit_cont rabbitmqctl await_startup --timeout 30

echo RabbitMQ is ready!


echo Starting DB
docker run -p 5432:5432 --name postgres_container -e POSTGRES_USER=user -e POSTGRES_PASSWORD=password -e POSTGRES_DB=scraping -d -v ./create.sql:/docker-entrypoint-initdb.d/create.sql -v pgdata:/var/lib/postgresql/data postgres:16-alpine

echo PostgreSQL is ready!

echo Starting backend...
start "Backend" cmd /k "uvicorn server:app --host 0.0.0.0 --port 8000 --reload"



echo Starting frontend...
cd dashboard
start "Frontend" cmd /k "npm run dev"
cd ..

echo startig scraper service...
cd ScrapingService
start "Scraper service" cmd /k "tsx ./consumer.ts"

echo.
echo ✅ Servers started in separate windows!
echo Close each window to stop the servers.
pause