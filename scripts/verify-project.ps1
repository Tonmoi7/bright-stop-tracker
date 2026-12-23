
$ErrorActionPreference = "Continue"

$ProjectRoot = Split-Path -Parent $PSScriptRoot
Set-Location $ProjectRoot

$Results = [System.Collections.Generic.List[object]]::new()

function Invoke-Check {
    param(
        [string]$Name,
        [scriptblock]$Command
    )

    Write-Host ""
    Write-Host "====================================" -ForegroundColor Cyan
    Write-Host "CHECK: $Name" -ForegroundColor Cyan
    Write-Host "====================================" -ForegroundColor Cyan

    try {
        & $Command

        $ExitCode = 0

        if ($LASTEXITCODE -ne $null) {
            $ExitCode = $LASTEXITCODE
        }

        if ($ExitCode -eq 0) {
            Write-Host "PASS: $Name" -ForegroundColor Green
            $Results.Add([pscustomobject]@{
                Check = $Name
                Status = "PASS"
            })
        }
        else {
            Write-Host "FAIL: $Name (Exit code: $ExitCode)" -ForegroundColor Red
            $Results.Add([pscustomobject]@{
                Check = $Name
                Status = "FAIL"
            })
        }
    }
    catch {
        Write-Host "FAIL: $Name - $($_.Exception.Message)" -ForegroundColor Red
        $Results.Add([pscustomobject]@{
            Check = $Name
            Status = "FAIL"
        })
    }
}

Write-Host ""
Write-Host "XUROKHYA PROJECT VERIFICATION" -ForegroundColor Yellow
Write-Host "Project: $ProjectRoot"

# 1. TypeScript
Invoke-Check "TypeScript" {
    npx tsc --noEmit
}

# 2. Unit tests
Invoke-Check "Unit Tests" {
    npm run test
}

# 3. ESLint
Invoke-Check "ESLint" {
    npm run lint
}

# 4. Deno Edge Functions
$Functions = @(
    "admin-members",
    "whatsapp-manager",
    "whatsapp-webhook"
)

foreach ($FunctionName in $Functions) {
    $FunctionPath = ".\supabase\functions\$FunctionName\index.ts"

    if (Test-Path $FunctionPath) {
        Invoke-Check "Deno: $FunctionName" {
            deno check --no-lock $FunctionPath
        }
    }
    else {
        $Results.Add([pscustomobject]@{
            Check = "Deno: $FunctionName"
            Status = "FAIL"
        })
        Write-Host "FAIL: Missing $FunctionPath" -ForegroundColor Red
    }
}

# 5. Production GitHub Pages build
Invoke-Check "GitHub Pages Build" {
    npm run build:pages
}

# 6. Git whitespace validation
Invoke-Check "Git Diff Check" {
    git diff --check
}

# 7. Environment file tracking check
Invoke-Check "Environment Secret Tracking" {
    $TrackedEnv = @(git ls-files ".env" ".env.local" ".env.production")

    if ($TrackedEnv.Count -gt 0) {
        Write-Host "Tracked environment files detected:" -ForegroundColor Red
        $TrackedEnv | ForEach-Object { Write-Host $_ }
        throw "Environment files must not be tracked."
    }

    Write-Host "No tracked local environment files found."
}

# Final report
Write-Host ""
Write-Host "====================================" -ForegroundColor Cyan
Write-Host "XUROKHYA VERIFICATION REPORT" -ForegroundColor Yellow
Write-Host "====================================" -ForegroundColor Cyan

$Results | Format-Table -AutoSize

$Passed = @($Results | Where-Object { $_.Status -eq "PASS" }).Count
$Failed = @($Results | Where-Object { $_.Status -eq "FAIL" }).Count

Write-Host "Passed: $Passed" -ForegroundColor Green
Write-Host "Failed: $Failed" -ForegroundColor $(if ($Failed -gt 0) { "Red" } else { "Green" })

if ($Failed -gt 0) {
    Write-Host "VERIFICATION FAILED - Review the errors above." -ForegroundColor Red
    exit 1
}

Write-Host "ALL CHECKS PASSED!" -ForegroundColor Green
exit 0
