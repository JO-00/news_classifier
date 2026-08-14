# Ensure UTF-8 output so emojis don't break in terminal
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$ErrorActionPreference = "Stop"
$processes = @()

function Stop-All {
    Write-Host "`n🛑 Killing all processes..." -ForegroundColor Red
    
    foreach ($p in $processes) {
        if ($p -and -not $p.HasExited) {
            Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue
        }
    }

    # Clear port 8000 listeners explicitly
    Get-NetTCPConnection -LocalPort 8000 -ErrorAction SilentlyContinue | ForEach-Object {
        Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue
    }

    # Stop containers individually with error suppression
    docker rm -f postgres_container 2>&1 | Out-Null
    docker rm -f rabbit_cont 2>&1 | Out-Null

    Write-Host "✅ All killed!" -ForegroundColor Green
}

# Fixed Helper function to poll health endpoint
function Wait-ForHealth {
    param (
        [string]$Url,
        [int]$TimeoutSeconds = 90
    )
    $startTime = Get-Date
    Write-Host "Waiting for backend at $Url..." -NoNewline

    while (((Get-Date) - $startTime).TotalSeconds -lt $TimeoutSeconds) {
        try {
            $response = Invoke-RestMethod -Uri $Url
            # Check if JSON payload returned 'ok' status or standard HTTP success
            if ($response.status -eq "ok" -or $response -ne $null) {
                Write-Host " Ready! ✅" -ForegroundColor Green
                return $true
            }
        }
        catch {
            Write-Host "." -NoNewline
            Start-Sleep -Seconds 1
        }
    }
    
    Write-Host " Timed out waiting for backend! ❌" -ForegroundColor Red
    throw "Backend health check failed at $Url"
}

try {
    Write-Host "🧹 Pre-flight port 8000 cleanup..." -ForegroundColor Yellow
    Get-NetTCPConnection -LocalPort 8000 -ErrorAction SilentlyContinue | ForEach-Object {
        Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue
    }

    Write-Host "🚀 Starting servers..." -ForegroundColor Cyan

    Write-Host "Starting POSTGRES..."
    docker run -p 5432:5432 --name postgres_container -e POSTGRES_USER=user -e POSTGRES_PASSWORD=password -e POSTGRES_DB=scraping -d -v ./create.sql:/docker-entrypoint-initdb.d/create.sql -v pgdata:/var/lib/postgresql/data postgres:16-alpine | Out-Null

    Write-Host "Waiting for POSTGRES..."
    Start-Sleep -Seconds 2
    
    # Safe check for PostgreSQL readiness without throwing native exceptions
    $pgReady = $false
    while (-not $pgReady) {
        $null = docker exec postgres_container pg_isready -U user 2>&1
        if ($LASTEXITCODE -eq 0) {
            $pgReady = $true
        } else {
            Start-Sleep -Seconds 2
        }
    }

    Write-Host "Starting RABBITMQ..."
    docker run -p 5672:5672 -p 15672:15672 -d --name rabbit_cont rabbitmq:3-management | Out-Null

    Write-Host "Waiting for RabbitMQ..."
    Start-Sleep -Seconds 5
    $null = docker exec rabbit_cont rabbitmqctl await_startup --timeout 30 2>&1

    Write-Host "Starting backend..."
    $processes += Start-Process cmd.exe -ArgumentList "/c uvicorn server:app --host 0.0.0.0 --port 8000" -PassThru -NoNewWindow

    Wait-ForHealth -Url "http://localhost:8000/health" -TimeoutSeconds 300

    Write-Host "Starting frontend..."
    $processes += Start-Process cmd.exe -ArgumentList "/c npm run dev" -WorkingDirectory ".\dashboard" -PassThru -NoNewWindow

    Write-Host "Starting scraper..."
    $processes += Start-Process cmd.exe -ArgumentList "/c tsx ./consumer.ts" -WorkingDirectory ".\ScrapingService" -PassThru -NoNewWindow

    Write-Host "`n✅ All servers started!" -ForegroundColor Green
    Write-Host "Press Ctrl+C to stop everything."

    while ($true) {
        Start-Sleep -Seconds 1
    }
}
finally {
    Stop-All
}