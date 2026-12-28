# Deploy to nasrqasim-s-projects (Vercel)

**Dashboard:** [nasrqasim-s-projects](https://vercel.com/nasrqasim-s-projects)  
**Project:** `qurtaba-academy-of-excellence-bela`

## Production URLs

| URL | Purpose |
|-----|---------|
| https://qurtaba-academy-of-excellence-bela.vercel.app | **Primary** production alias |
| https://qurtaba-academy-of-excellence-bela-phi.vercel.app | Latest deployment alias |
| https://qurtaba-academy-of-excellence-bela-nasrqasim-s-projects.vercel.app | Team-scoped alias |

> Vercel uses `*.vercel.app` domains. A suffix like `.school.vercel.app` is not supported unless you add a **custom domain** (e.g. `school.yourdomain.com`) in the Vercel dashboard.

## 1. CLI login

```powershell
cd "d:\Qurtaba public school\qurtaba_school_erp"
vercel login
vercel whoami --scope nasrqasim-s-projects
```

## 2. One-command deploy

```powershell
.\scripts\deploy-nasrqasim.ps1
```

Or manually:

```powershell
Remove-Item -Recurse -Force .vercel -ErrorAction SilentlyContinue
vercel link --yes --project qurtaba-academy-of-excellence-bela --scope nasrqasim-s-projects
vercel deploy --prod --scope nasrqasim-s-projects --yes
vercel alias set <deployment-url> qurtaba-academy-of-excellence-bela.vercel.app --scope nasrqasim-s-projects
```

## 3. Environment variables (Production)

Set in [Project Settings → Environment Variables](https://vercel.com/nasrqasim-s-projects/qurtaba-academy-of-excellence-bela/settings/environment-variables) or sync from `.env.local`:

| Variable | Required |
|----------|----------|
| `MONGODB_URI` | Yes |
| `JWT_SECRET` | Yes |
| `NEXT_PUBLIC_API_URL` | Yes (`/api`) |
| `CLOUDINARY_URL` | Optional (uploads) |

## 4. MongoDB Atlas

Allow Vercel serverless IPs: **Network Access → Allow Access from Anywhere** (`0.0.0.0/0`), then wait 1–2 minutes.

## 5. Verify production

```powershell
npm run verify:prod
curl.exe https://qurtaba-academy-of-excellence-bela.vercel.app/api/health
```

## Default admin login

- Email: `admin@qurtaba.edu.pk` or username: `superadmin`
- Password: `admin123`

## Old account

The previous deployment under `nasrofficcial-8156s-projects` is separate. Remove it from that Vercel account’s dashboard if you no longer need it (this CLI session is linked to **nasrqasim-s-projects** only).
