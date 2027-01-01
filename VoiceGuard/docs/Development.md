# Development

## Setup on another Windows PC

Install Node.js 22 or 24 and Python 3.11 or 3.12. In a fresh checkout, run `python deploy/models.py` from the repository root to download and verify both models. If you have the college copy, the models are included. Run these once inside `VoiceGuard`.

```powershell
npm ci
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend/requirements.txt
Copy-Item backend/.env.example backend/.env
```

Set `MONGO_URI` in the new `backend/.env`. For local mode, install MongoDB Community. The audio worker uses a project virtual environment, the dedicated Windows profile environment, or the active Python.

## Commands

| Location | Command | Purpose |
|---|---|---|
| Root | `npm run dev` | Start both servers |
| frontend | `npm run dev` | React and Vite on 5173 |
| backend | `npm run dev` | Node.js and Express on 8765 |
| Root | `npm test` | Jest and Vitest |
| Root | `npm run build` then `npm start` | Serve the production UI from Express |

Jest and Vitest use temporary data. Backend tests need MongoDB Community and ignore your configured URI. TC69–77 cover Chrome workflows. TC73 was repeated with the new detector. TC78–81 cover the scoring update.

Vercel runs the API in Mumbai alongside the database. The browser shares list requests for 15 seconds, then shows the last snapshot for up to a minute while refreshing. Signing out clears the in-memory cache. Audio, safe words and invitation codes never enter that cache.

## Voice scoring

WebRTC VAD selects speech, including quiet voices. [Tropa](https://huggingface.co/wasitaigeneratedcom/ai-voice-detector-small) scores up to six seconds at a time, moving three seconds per step. It averages the highest 30% of raw outputs before calibration. Dhwani provides a separate comparison on three-second windows.

An AI score up to 20% supports **Likely human** if every window stays below 50%. A score of about 96.14% or higher supports **Likely AI-generated**. Insufficient speech, uncertain scores or strongly opposed windows return **Inconclusive**. A score cannot verify identity.

New scans store `method: tropa-v1`. Earlier scans required agreement from both models. The app discards audio, so older recordings need a fresh upload. Model credits are in `backend/models/NOTICE.txt`.

## Configuration and API

**Configuration** — dotenv reads `backend/.env`. Restart after editing it. With a blank URI only, the first local start imports older SQLite records read-only. Sign in again and renew old invitations. A configured URI uses that database directly.

**Family phrases** — The default key stays in `%LOCALAPPDATA%\VoiceGuard\phrase-v2.key`. To use one hosted database from multiple PCs, configure the same private 64-digit hexadecimal `FAMILY_KEY` before first use. Back up the key separately.

**API** — Use the same origin, the session cookie and header `X-VoiceGuard: 1` on writes. Paths below start at `/api`.

| Method | Path | Purpose |
|---|---|---|
| POST | register, login, logout | Account and sessions |
| GET, PATCH | me | Read or update profile |
| PUT | me/password | Rotate password and invalidate other sessions |
| GET, POST | analyses | History or multipart field `file` |
| DELETE | analyses/{id} | Remove own result |
| GET, POST | families | Membership list or group creation |
| POST | families/join, families/{id}/invite, families/{id}/reveal | Redeem, issue or reveal |
| PUT | families/{id}/word | Owner changes phrase |
| DELETE | families/{id}/members/{user} | Owner removes member or member leaves |
| GET, POST | incidents | List linked entries or create a report |
| GET | reports, health | Aggregates or readiness |

`VOICEGUARD_DATA` overrides the private local profile folder.
