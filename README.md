# VoiceGuard

Check a short recording for synthetic speech, set a private family phrase and keep a record of suspicious calls. A score cannot verify a caller's identity.

## Run locally

Install Node.js 22 or 24, Python 3.11 or 3.12 and MongoDB Community or use a MongoDB URI. From the repository root on Windows, run the following in PowerShell.

```powershell
cd VoiceGuard
npm ci
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend/requirements.txt
.\.venv\Scripts\python.exe ../deploy/models.py
Copy-Item backend/.env.example backend/.env
npm run dev
```

The download verifies both [model files](VoiceGuard/backend/models/NOTICE.txt) and needs about 1.6 GB. For a hosted database, set `MONGO_URI` before starting. Use the original `FAMILY_KEY` when sharing an existing database.

Open [VoiceGuard](http://127.0.0.1:5173) and try the human and synthetic samples. Run `npm test` with MongoDB Community installed. See [development notes](VoiceGuard/docs/Development.md) for API routes.

## Vercel

Deploy from the repository root. Configure `MONGO_URI` and a private 64-character hexadecimal `FAMILY_KEY` as sensitive production variables. Keep the key stable. The build packages the React app, Express API and Python worker. Audio is processed in memory on the server for hosted checks and on the computer for local checks.
