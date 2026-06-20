// render.mjs — render every clips/<id>.clip.json into out/<id>.mp4 (1080x1920).
// Phase A endpoint: reels land in out/ for review. Resume-safe (skips already-rendered).
import { bundle } from "@remotion/bundler";
import { renderMedia, selectComposition } from "@remotion/renderer";
import fs from "fs";
import path from "path";
import { ROOT, CLIPS_DIR, OUT_DIR, CHROME } from "./config.mjs";

const REMOTION = path.join(ROOT, "remotion");
const PUBLIC = path.join(REMOTION, "public");          // bundled-in assets (music)
fs.mkdirSync(PUBLIC, { recursive: true });

const MUSIC = fs.existsSync(path.join(PUBLIC, "music.mp3")) ? "music.mp3" : null;
if (!MUSIC) console.log("note: remotion/public/music.mp3 not found — rendering without music bed.");

const clips = fs.readdirSync(CLIPS_DIR).filter((f) => f.endsWith(".clip.json"));
const todo = clips.filter((f) => {
  const id = f.replace(".clip.json", "");
  return !fs.existsSync(path.join(OUT_DIR, `${id}.mp4`));
});
console.log(`Clips: ${clips.length} | to render: ${todo.length}`);
if (!todo.length) process.exit(0);

console.log("Bundling...");
// Pre-built serveUrl serves assets from <bundle>/public. publicDir tells bundle which dir
// to copy (music). Per-clip videos are dropped into the bundle's public dir at render time —
// the render server serves them live without re-bundling.
const serveUrl = await bundle({ entryPoint: path.join(REMOTION, "index.ts"), publicDir: PUBLIC });
const BUNDLE_PUBLIC = path.join(serveUrl, "public");
fs.mkdirSync(BUNDLE_PUBLIC, { recursive: true });
const browserExecutable = fs.existsSync(CHROME) ? CHROME : undefined;
let done = 0, errors = 0;

for (const f of todo) {
  const clip = JSON.parse(fs.readFileSync(path.join(CLIPS_DIR, f), "utf8"));
  const id = clip.id;
  const out = path.join(OUT_DIR, `${id}.mp4`);
  try {
    // stage the clip mp4 into the bundle's public dir so staticFile() can serve it
    fs.copyFileSync(clip.clip_mp4, path.join(BUNDLE_PUBLIC, `${id}.mp4`));

    const inputProps = {
      videoFile: `${id}.mp4`,
      captions: clip.captions,
      headline: clip.headline,
      source: clip.channel,
      musicFile: MUSIC,
      durationInSeconds: clip.duration,
    };

    const composition = await selectComposition({
      serveUrl, id: "NewsReel", inputProps,
      browserExecutable, chromiumOptions: { gl: "angle" },
    });
    await renderMedia({
      composition, serveUrl, codec: "h264", outputLocation: out, inputProps,
      browserExecutable, chromiumOptions: { gl: "angle" }, concurrency: 4,
      onProgress: ({ progress }) => process.stdout.write(`\r  ${id} ${Math.round(progress * 100)}%   `),
    });

    fs.writeFileSync(out.replace(/\.mp4$/, ".json"), JSON.stringify({
      ...clip, out, rendered: new Date().toISOString(),
    }, null, 2));
    fs.rmSync(path.join(BUNDLE_PUBLIC, `${id}.mp4`), { force: true });
    done++;
    console.log(`\n  ✓ out/${id}.mp4 — "${clip.headline}"`);
  } catch (e) {
    errors++;
    console.log(`\n  ERROR ${id}: ${e.message.split("\n")[0]}`);
  }
}
console.log(`\nRender done: ${done} ok, ${errors} errors.`);
