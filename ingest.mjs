// ingest.mjs — poll whitelisted PK news YouTube channels, download fresh hard-news candidates.
// Writes raw/<id>.mp4 (+ raw/<id>.<lang>.vtt auto-subs when available) and raw/<id>.meta.json.
// Cheap prefilter only (junk regex + recency + duration); the full editorial+Groq gate runs in build.mjs.
import { execFile } from "child_process";
import { promisify } from "util";
import fs from "fs";
import path from "path";
import {
  CHANNELS, RAW_DIR, PER_CHANNEL_LIMIT, MAX_VIDEO_AGE_HOURS,
  MIN_DURATION_SEC, MAX_DURATION_SEC, loadSeen, saveSeen,
} from "./config.mjs";
import { isJunk } from "./lib/gate.mjs";

const pexec = promisify(execFile);
const MAX_DOWNLOADS_PER_RUN = 8;
const ytdlp = (args) => pexec("python", ["-m", "yt_dlp", ...args], { maxBuffer: 1 << 26 });

const seen = loadSeen();
let downloads = 0;

for (const ch of CHANNELS) {
  if (downloads >= MAX_DOWNLOADS_PER_RUN) break;
  console.log(`\n== ${ch.label} ==`);
  let listing;
  try {
    const { stdout } = await ytdlp([
      "--flat-playlist", "--playlist-end", String(PER_CHANNEL_LIMIT),
      "--print", "%(id)s\t%(title)s\t%(duration)s", ch.url,
    ]);
    listing = stdout.trim().split("\n").filter(Boolean);
  } catch (e) { console.log(`  list failed: ${e.message.split("\n")[0]}`); continue; }

  for (const line of listing) {
    if (downloads >= MAX_DOWNLOADS_PER_RUN) break;
    const [id, title, durStr] = line.split("\t");
    if (!id || seen.has(id)) continue;
    if (isJunk(title)) { console.log(`  skip junk: ${title}`); seen.add(id); continue; }

    const url = `https://www.youtube.com/watch?v=${id}`;
    // Full metadata for recency + live + duration check.
    let meta;
    try {
      const { stdout } = await ytdlp(["-j", "--no-download", url]);
      meta = JSON.parse(stdout);
    } catch (e) { console.log(`  meta failed ${id}: ${e.message.split("\n")[0]}`); continue; }

    if (meta.live_status && meta.live_status !== "not_live" && meta.live_status !== "was_live") {
      console.log(`  skip live: ${title}`); seen.add(id); continue;
    }
    const dur = meta.duration || +durStr || 0;
    if (dur < MIN_DURATION_SEC || dur > MAX_DURATION_SEC) {
      console.log(`  skip duration ${dur}s: ${title}`); seen.add(id); continue;
    }
    const ts = meta.timestamp ? meta.timestamp * 1000
      : meta.upload_date ? Date.parse(meta.upload_date.replace(/(\d{4})(\d{2})(\d{2})/, "$1-$2-$3")) : 0;
    const ageH = ts ? (Date.now() - ts) / 3.6e6 : 999;
    if (ageH > MAX_VIDEO_AGE_HOURS) { console.log(`  skip stale ${ageH.toFixed(0)}h: ${title}`); seen.add(id); continue; }

    console.log(`  ↓ ${title} (${dur}s, ${ageH.toFixed(0)}h old)`);
    try {
      // 1) video only — the googlevideo CDN isn't rate-limited like the subtitle endpoint.
      await ytdlp([
        "-f", "bv*[height<=1080][ext=mp4]+ba[ext=m4a]/b[ext=mp4]/b",
        "--merge-output-format", "mp4", "--no-playlist", "--retries", "5",
        "-o", path.join(RAW_DIR, "%(id)s.%(ext)s"),
        url,
      ]);
      // 2) auto-subs in a SEPARATE call that is allowed to fail (timedtext 429s often).
      //    Whisper is the transcript fallback, so a sub miss is harmless.
      try {
        await ytdlp([
          "--skip-download", "--write-auto-subs", "--sub-langs", "en.*,ur.*",
          "--sub-format", "vtt", "--convert-subs", "vtt", "--no-playlist",
          "-o", path.join(RAW_DIR, "%(id)s.%(ext)s"),
          url,
        ]);
      } catch { console.log("    (auto-subs unavailable — will Whisper)"); }
      fs.writeFileSync(path.join(RAW_DIR, `${id}.meta.json`), JSON.stringify({
        id, title, channel: ch.label, duration: dur, upload_ts: ts,
      }, null, 2));
      seen.add(id);
      downloads++;
      console.log(`  ✓ raw/${id}.mp4`);
    } catch (e) { console.log(`  download failed ${id}: ${e.message.split("\n")[0]}`); }
  }
}

saveSeen(seen);
console.log(`\nIngest done. Downloaded ${downloads} candidate(s).`);
