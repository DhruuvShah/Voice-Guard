# VoiceGuard

On this PC, run `npm run dev` in this folder. On a new PC, follow [Setup](docs/Development.md) first.

1. Set `MONGO_URI` in `backend/.env` to your MongoDB URI with a database name. Leave it blank to run a private local database using an installed MongoDB Community server.
2. Run `npm run dev`. Open [VoiceGuard](http://127.0.0.1:5173) after the API starts. Press Ctrl+C to stop both servers.
3. Register or sign in. Follow the six highlights. The **?** beside your profile replays the tour.

**Demo** — Try both samples and open the model details. Expect **Likely human** for Human.wav and **Likely AI-generated** for Synthetic.wav. Older scans keep their original results. Select **Upload again** to run the updated check.

**Sharing** — Keep your real `.env`, credentials and Windows data private. Share `.env.example` instead. For a local demonstration, install MongoDB Community first. A hosted database needs internet access. Keep both files in `backend/models` with the project. Install the Python dependencies on each new PC.

**College viva** — In the private college folder, open `docs/Presentation` for the slides and demo video, `docs/Evidence` for test cases and `docs/VoiceGuard Project Report.pdf` for the report.
