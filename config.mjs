// Shared config for the SACH reels pipeline.
import path from "path";
import { fileURLToPath } from "url";
import fs from "fs";

export const ROOT = path.dirname(fileURLToPath(import.meta.url));
export const RAW_DIR   = path.join(ROOT, "raw");      // downloaded full videos
export const CLIPS_DIR = path.join(ROOT, "clips");    // ffmpeg-cut segments + clip.json + whisper json
export const OUT_DIR   = path.join(ROOT, "out");      // rendered reels (Phase A lands here)
export const STATE_DIR = path.join(ROOT, "state");    // tracked in git so cloud runs remember across runs
export const SEEN_FILE = path.join(STATE_DIR, "seen.json");

for (const d of [RAW_DIR, CLIPS_DIR, OUT_DIR, STATE_DIR]) fs.mkdirSync(d, { recursive: true });

// OS-aware tool paths. On Linux (GitHub Actions) everything comes from PATH; on local
// Windows we use the bundled/installed binaries. Override any of them via .env.
const isWin = process.platform === "win32";
export const FFMPEG = process.env.FFMPEG_BIN ||
  (isWin ? "C:\\Users\\rapid\\Desktop\\reels-engine\\node_modules\\@remotion\\compositor-win32-x64-msvc\\ffmpeg.exe" : "ffmpeg");
export const WHISPER = process.env.WHISPER_BIN ||
  (isWin ? "C:\\Users\\rapid\\AppData\\Local\\Programs\\Python\\Python312\\Scripts\\whisper.exe" : "whisper");
// CHROME empty on Linux → Remotion uses its own downloaded Chrome Headless Shell.
export const CHROME = process.env.CHROME_BIN ||
  (isWin ? "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe" : "");
export const YTDLP_CMD = process.env.YTDLP_CMD || "python"; // "python" -m yt_dlp (override to "yt-dlp" if standalone)

// Whitelisted OFFICIAL Pakistani news YouTube channels.
// Keep to official broadcaster handles only (least likely to issue strikes; on-screen attribution added).
// label is burned into the reel as source attribution.
// Verified-resolving handles (checked via yt-dlp). Add ARY/Dunya/Express once their
// current handles are confirmed (their old handles 404'd at build time).
export const CHANNELS = [
  { label: "Geo News",  url: "https://www.youtube.com/@geonews/videos" },
  { label: "Dawn News", url: "https://www.youtube.com/@DawnNewsEnglish/videos" },
  { label: "Samaa TV",  url: "https://www.youtube.com/@SAMAATV/videos" },
  { label: "HUM News",  url: "https://www.youtube.com/@HUMNewsPakistan/videos" },
  { label: "Such TV",   url: "https://www.youtube.com/@SuchTV/videos" },
];

// Ingest filters
export const MAX_VIDEO_AGE_HOURS = 24;   // only consider uploads newer than this
export const MIN_DURATION_SEC    = 60;   // skip < 1 min (likely teasers)
export const MAX_DURATION_SEC    = 1800; // skip > 30 min (long live streams)
export const PER_CHANNEL_LIMIT   = 5;    // newest N uploads to inspect per channel per run

// Clip selection
export const CLIP_MIN_SEC = 30;
export const CLIP_MAX_SEC = 50;
export const PAD_START_SEC = 0.2; // cushion so speaker not clipped
export const PAD_END_SEC   = 0.5;

// Selection strictness. Phase A: false (verify is advisory — you review out/ anyway).
// Phase B: set STRICT_VERIFY=true in .env to drop clips the model flags UNCERTAIN.
export const STRICT_VERIFY = (loadEnv().STRICT_VERIFY || "false").toLowerCase() === "true";

// Render
export const FPS = 30;
export const WIDTH = 1080;
export const HEIGHT = 1920;

// ── tiny .env loader (same shape as content-engine/post-today.mjs) ──
export function loadEnv() {
  const env = {};
  const p = path.join(ROOT, ".env");
  if (!fs.existsSync(p)) return env;
  for (const line of fs.readFileSync(p, "utf8").split("\n")) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const i = t.indexOf("=");
    if (i < 0) continue;
    env[t.slice(0, i).trim()] = t.slice(i + 1).trim();
  }
  return env;
}

export function loadSeen() {
  try { return new Set(JSON.parse(fs.readFileSync(SEEN_FILE, "utf8"))); }
  catch { return new Set(); }
}
export function saveSeen(set) {
  fs.writeFileSync(SEEN_FILE, JSON.stringify([...set], null, 2));
}
