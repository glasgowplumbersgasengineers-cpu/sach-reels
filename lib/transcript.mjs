// Transcript loading. Prefers YouTube auto-subs (fast, free) downloaded at ingest;
// falls back to local Whisper. Returns merged caption segments [{text,startTime,endTime}].
import { execFile } from "child_process";
import { promisify } from "util";
import fs from "fs";
import path from "path";
import { RAW_DIR, WHISPER, loadEnv } from "../config.mjs";

const pexec = promisify(execFile);
const env = loadEnv();

function toSec(ts) {
  // "HH:MM:SS.mmm" or "HH:MM:SS,mmm"
  const m = ts.replace(",", ".").match(/(\d+):(\d+):(\d+(?:\.\d+)?)/);
  if (!m) return 0;
  return +m[1] * 3600 + +m[2] * 60 + parseFloat(m[3]);
}

export function parseVTT(vtt) {
  const out = [];
  const lines = vtt.split("\n");
  let cur = null;
  for (let line of lines) {
    line = line.replace(/<[^>]+>/g, "").trim(); // strip inline timing tags
    const tm = line.match(/(\d+:\d+:\d+[.,]\d+)\s*-->\s*(\d+:\d+:\d+[.,]\d+)/);
    if (tm) { if (cur && cur.text) out.push(cur); cur = { startTime: toSec(tm[1]), endTime: toSec(tm[2]), text: "" }; }
    else if (cur && line && !/^WEBVTT|^Kind:|^Language:|^\d+$/.test(line)) {
      cur.text = (cur.text ? cur.text + " " : "") + line;
    }
  }
  if (cur && cur.text) out.push(cur);
  // de-dup consecutive identical lines (common in auto-subs)
  return out.filter((c, i) => i === 0 || c.text !== out[i - 1].text);
}

export function parseWhisperJSON(jsonStr) {
  const segs = JSON.parse(jsonStr).segments || [];
  return segs.map((s) => ({ text: s.text.trim(), startTime: s.start, endTime: s.end }));
}

// merge tiny captions for readability (ported from video-editor transcriptionParser)
export function mergeShort(caps, min = 1.2, max = 4.5) {
  const merged = [];
  let cur = null;
  for (const c of caps) {
    if (!cur) { cur = { ...c }; continue; }
    const dur = cur.endTime - cur.startTime;
    const grown = c.endTime - cur.startTime;
    if (dur < min && grown <= max) { cur.text += " " + c.text; cur.endTime = c.endTime; }
    else { merged.push(cur); cur = { ...c }; }
  }
  if (cur) merged.push(cur);
  return merged;
}

// Returns merged segments for a given video id. id => raw/<id>.mp4 (+ optional .vtt).
export async function getTranscript(id) {
  // 1. auto-sub VTT if ingest grabbed one
  const vtt = fs.readdirSync(RAW_DIR).find((f) => f.startsWith(id) && f.endsWith(".vtt"));
  if (vtt) {
    const caps = parseVTT(fs.readFileSync(path.join(RAW_DIR, vtt), "utf8"));
    if (caps.length) return mergeShort(caps);
  }
  // 2. Whisper fallback (reuse cached json if a prior run already transcribed this id)
  const jsonPath = path.join(RAW_DIR, `${id}.json`);
  if (!fs.existsSync(jsonPath)) {
    const model = env.WHISPER_MODEL || "small";
    const mp4 = path.join(RAW_DIR, `${id}.mp4`);
    await pexec(WHISPER, [mp4, "--model", model, "--output_format", "json", "--output_dir", RAW_DIR, "--verbose", "False"], { maxBuffer: 1 << 26 });
  }
  return mergeShort(parseWhisperJSON(fs.readFileSync(jsonPath, "utf8")));
}
