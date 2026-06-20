// ffmpeg slice + scale-to-fill 1080x1920. Uses bundled ffmpeg from reels-engine, falls back to PATH.
import { execFile } from "child_process";
import { promisify } from "util";
import fs from "fs";
import { FFMPEG, WIDTH, HEIGHT } from "../config.mjs";

const pexec = promisify(execFile);
const BIN = fs.existsSync(FFMPEG) ? FFMPEG : "ffmpeg";

// Cut [start,end] from src, re-encode to a clean 9:16 fill (center-crop), strip audio
// (reels are silent + captions + music added at render). Returns outPath.
export async function cutClip(src, start, end, outPath) {
  const dur = (end - start).toFixed(2);
  const vf = `scale=${WIDTH}:${HEIGHT}:force_original_aspect_ratio=increase,crop=${WIDTH}:${HEIGHT}`;
  await pexec(BIN, [
    "-y",
    "-ss", String(start.toFixed(2)),
    "-i", src,
    "-t", dur,
    "-vf", vf,
    "-an",                  // drop original audio
    "-c:v", "libx264",
    "-preset", "veryfast",
    "-pix_fmt", "yuv420p",
    "-r", "30",
    outPath,
  ], { maxBuffer: 1 << 26 });
  return outPath;
}
