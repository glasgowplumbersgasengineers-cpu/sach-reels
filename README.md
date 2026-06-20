# SACH Reels — autonomous Pakistan news reels (Phase A)

Video-driven pipeline: poll whitelisted official PK news YouTube channels → Whisper/auto-sub
transcript → SACH editorial gate → Groq picks a 30–50s self-contained segment + headline →
verify → ffmpeg cut to 1080×1920 → Remotion render (Dawn-style headline band + captions +
progress bar + SACH branding, silent + optional music bed).

**Runs in the cloud (GitHub Actions) on a schedule — your PC can be off.** Also runs locally.
LLM is online + free (Google Gemini). **Phase A renders to `out/` only — nothing is posted.**
Phase B (`post.mjs`) publishes to Instagram, hard-gated behind `LIVE=true` + `--go`.

## Cloud (GitHub Actions) — the always-on path
Workflow: `.github/workflows/reels.yml` (cron 06:00 & 16:00 UTC + manual run button).
It installs ffmpeg/yt-dlp/Whisper/Node, runs ingest→build→render, uploads reels as a
downloadable artifact, and commits `state/` back so it never re-posts. Posting happens only
when the repo variable `LIVE=true`.

Set these in the GitHub repo (Settings → Secrets and variables → Actions):
- Secret `GEMINI_API_KEY` — free key from aistudio.google.com
- Secret `IG_SACH_TOKEN`, `IG_SACH_ID` — for Phase B posting
- Variable `LIVE` = `false` (Phase A) → `true` when ready to post
- Variable `STRICT_VERIFY` = `false` (optional; `true` drops UNCERTAIN clips)

## Setup
```
cd D:\sach-reels
npm install
copy .env.example .env      # fill GROQ_API_KEY (and IG_* for Phase B)
# optional: drop a royalty-free bed at remotion\public\music.mp3
```
Requires (already on this machine): Node, Python 3.12, `yt-dlp` (pip), `whisper.exe`, ffmpeg.

## Run (Phase A — dry-run)
```
powershell -File run.ps1          # ingest -> build -> render
# or step by step:
npm run ingest                    # download fresh candidates -> raw/
node build.mjs                    # transcribe + gate + select + cut -> clips/
npm run render                    # render reels -> out/
```
Review `out/*.mp4`. Tune Groq prompts in `lib/select.mjs` / `lib/gate.mjs` if selection is off.

## Go live (Phase B)
1. Verify a few days of `out/` quality.
2. Set `LIVE=true` and `IG_SACH_TOKEN` / `IG_SACH_ID` in `.env`.
3. `powershell -File run.ps1 -Post`  (posts one reel per run, ≥2.5h apart, no repeats).
4. Schedule: `SETUP-TASK-SCHEDULER.ps1` (add `-Post` to the action when ready).

## Files
| File | Role |
|---|---|
| `config.mjs` | channels, paths, thresholds, `.env`/seen loaders |
| `ingest.mjs` | yt-dlp poll + download fresh candidates → `raw/` |
| `build.mjs` | transcribe → gate → select → cut → `clips/<id>.clip.json` |
| `render.mjs` | Remotion render `clips/` → `out/` |
| `post.mjs` | Phase B IG reel publish (gated) |
| `lib/gate.mjs` | SACH PAK/junk regex + Groq editorial gate |
| `lib/select.mjs` | Groq segment pick + SAFE/UNCERTAIN verify |
| `lib/transcript.mjs` | VTT auto-sub / Whisper → merged captions |
| `lib/ffmpeg.mjs` | slice + 9:16 fill cut |
| `remotion/NewsReel.tsx` | the reel layout |

## Notes
- Source channel is attributed on-screen ("via …") — keep it; good hygiene and viewers expect it.
- Wrong-clip risk is contained by the editorial gate + SAFE/UNCERTAIN verify + Phase A review,
  not eliminated. Watch the first batches and tune the prompts in `lib/select.mjs`.
- Local render only (no Remotion Lambda). If throughput lags the news cycle, revisit Lambda.
