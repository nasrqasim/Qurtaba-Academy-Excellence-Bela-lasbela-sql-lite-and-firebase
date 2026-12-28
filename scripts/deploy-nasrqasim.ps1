# Deploy Qurtaba Academy to nasrqasim-s-projects on Vercel
# Dashboard: https://vercel.com/nasrqasim-s-projects

$ErrorActionPreference = "Stop"
$Scope = "nasrqasim-s-projects"
$Project = "qurtaba-academy-of-excellence-bela"

Set-Location $PSScriptRoot\..

Write-Host "=== Vercel deploy: $Scope / $Project ===" -ForegroundColor Cyan

vercel whoami --scope $Scope
if ($LASTEXITCODE -ne 0) { vercel login }

if (Test-Path .vercel) { Remove-Item -Recurse -Force .vercel }
vercel link --yes --project $Project --scope $Scope

$allowed = @('MONGODB_URI','JWT_SECRET','NEXT_PUBLIC_API_URL','CLOUDINARY_URL')
if (Test-Path .env.local) {
  Get-Content .env.local | ForEach-Object {
    if ($_ -match '^\s*([A-Za-z_][A-Za-z0-9_]*)=(.*)$' -and $_ -notmatch '^\s*#') {
      $name = $Matches[1]
      $val = $Matches[2].Trim().Trim('"').Trim("'")
      if ($allowed -contains $name -and $val -and $val -notmatch '^<') {
        Write-Host "Sync env: $name"
        $val | vercel env add $name production --scope $Scope --force 2>&1 | Out-Null
      }
    }
  }
}

npm run build
if ($LASTEXITCODE -ne 0) { throw "Local build failed. Fix errors before deploying." }

vercel deploy --prod --scope $Scope --yes

Write-Host ""
Write-Host "Production URLs:" -ForegroundColor Green
Write-Host "  https://qurtaba-academy-of-excellence-bela.vercel.app"
Write-Host "  https://qurtaba-academy-of-excellence-bela-phi.vercel.app"
Write-Host "Dashboard: https://vercel.com/nasrqasim-s-projects/qurtaba-academy-of-excellence-bela"
