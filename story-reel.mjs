// story-reel.mjs — renders a "who reported it" reel from live SACH data and,
// with --go, posts it to Instagram via the SACH post-reel function.
// Free stack: Remotion render on this PC, litterbox.catbox.moe temp hosting (72h),
// server-held Instagram token. No TV footage (no copyright risk).
//   node story-reel.mjs            render only (out/story-*.mp4 + .json)
//   node story-reel.mjs --go       render and post
import { bundle } from "@remotion/bundler";
import { renderMedia, selectComposition } from "@remotion/renderer";
import fs from "fs";
import path from "path";
import { ROOT, OUT_DIR, STATE_DIR, CHROME } from "./config.mjs";

const SUPABASE = "https://ravxdhdlvsnmcywhoczb.supabase.co";
const PUBLISHABLE = "sb_publishable_8n_AsELzjF9yWiBk216O7w_fet8fmev";
const CREDS = "D:/master-credentials.json";
const SACH_SRC = "D:/SACH/src/data";
const MUSIC_DIR = "D:/1ps-motion-studio/music/pixabay";
const MUSIC_TRACKS = ["corporate-minimal-164833.mp3", "modern-classical-warm-617623.mp3", "ambient-soft-495878.mp3", "corporate-technology-602443.mp3"];
const STORY_ENTRY = path.join(ROOT, "remotion", "story", "index.ts");
const STORY_PUBLIC = path.join(ROOT, "remotion", "story", "public");
const POSTED = path.join(STATE_DIR, "story-reels-posted.json");
const GO = process.argv.includes("--go");

const JUNK = /\b(?:price in pakistan|specifications?|exchange rates?|currency rates?|gold (?:price|rate)s?|weather|forecast|cricket|psl|match)\b|\bdollar at rs/i;

async function rest(pathAndQuery) {
  const res = await fetch(`${SUPABASE}/rest/v1/${pathAndQuery}`, { headers: { apikey: PUBLISHABLE, Authorization: `Bearer ${PUBLISHABLE}` } });
  if (!res.ok) throw new Error(`REST ${res.status}: ${await res.text()}`);
  return res.json();
}

function loadOutletDirectory() {
  const dir = {};
  // Names for every scraped outlet; leanings only from the site's published ratings.
  const scraper = fs.readFileSync("D:/SACH/supabase/functions/scrape-news/index.ts", "utf8");
  for (const m of scraper.matchAll(/\{ id: "([^"]+)", name: "([^"]+)"/g)) dir[m[1]] = { name: m[2], leaning: "unknown" };
  for (const f of ["sources.ts", "international-sources.ts"]) {
    const txt = fs.readFileSync(path.join(SACH_SRC, f), "utf8");
    for (const m of txt.matchAll(/id:\s*"([^"]+)",\s*name:\s*"([^"]+)"[\s\S]*?bias:\s*"([^"]+)"/g)) {
      dir[m[1]] = { name: m[2], leaning: m[3] };
    }
  }
  return dir;
}

const prettyId = (id) => id.charAt(0).toUpperCase() + id.slice(1);

function delayLabel(ms) {
  if (ms <= 0) return "First";
  const m = Math.round(ms / 60000);
  return m < 60 ? `+${m}m` : `+${Math.round(m / 60)}h`;
}

async function pickStory() {
  const since = new Date(Date.now() - 30 * 3600 * 1000).toISOString();
  const stories = await rest(`stories?select=id,title,topic,slug,published_at,editorial_score,importance_score,editorial_flag&published_at=gte.${since}&editorial_score=gte.7&order=editorial_score.desc,importance_score.desc&limit=40`);
  const reeled = new Set((await rest("reel_posts?select=story_id")).map((r) => r.story_id));
  let local = [];
  try { local = JSON.parse(fs.readFileSync(POSTED, "utf8")); } catch { /* none yet */ }
  local.forEach((p) => reeled.add(p.story_id));

  const candidates = stories.filter((s) => !s.editorial_flag && !reeled.has(s.id) && !JUNK.test(s.title) && s.topic !== "Sports");
  if (!candidates.length) return null;
  const ids = candidates.map((s) => s.id).join(",");
  const covs = await rest(`coverages?select=story_id,source_id,published_at&story_id=in.(${ids})`);
  const byStory = {};
  for (const c of covs) (byStory[c.story_id] ??= []).push(c);
  const score = (s) => new Set((byStory[s.id] || []).map((c) => c.source_id)).size * 10 + s.editorial_score;
  candidates.sort((a, b) => score(b) - score(a));
  const story = candidates[0];
  return { story, coverages: byStory[story.id] || [] };
}

function buildProps(story, coverages, outletDir, factCheck, musicFile) {
  const firstBySource = new Map();
  for (const c of coverages) {
    const t = c.published_at ? Date.parse(c.published_at) : Infinity;
    if (!firstBySource.has(c.source_id) || t < firstBySource.get(c.source_id)) firstBySource.set(c.source_id, t);
  }
  const ordered = [...firstBySource.entries()].sort((a, b) => a[1] - b[1]);
  const t0 = ordered[0]?.[1] ?? Date.now();
  const outlets = ordered.map(([id, t]) => {
    const info = outletDir[id] || { name: prettyId(id), leaning: "unknown" };
    return { name: info.name, leaning: info.leaning, delayLabel: ordered.length > 1 && Number.isFinite(t) ? delayLabel(t - t0) : null };
  });
  return {
    headline: story.title.length > 120 ? story.title.slice(0, 117) + "…" : story.title,
    topic: story.topic || "Pakistan",
    dateLabel: new Date(story.published_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }),
    outlets,
    totalOutlets: outlets.length,
    factCheck,
    musicFile,
  };
}

function buildCaption(story, props) {
  const names = props.outlets.slice(0, 4).map((o) => o.name);
  const more = props.totalOutlets > names.length ? " + more" : "";
  return [
    `📰 ${story.title}`,
    `🗞 Reported by: ${names.join(", ")}${more}\nHeadline and claims are as reported by ${names.length === 1 ? "this outlet" : "these outlets"}. Leaning labels are Sachhh's editorial opinion.`,
    `✅ Check any WhatsApp forward free 👉 sachhh.com/app`,
    `🔗 Full coverage: sachhh.com/story/${story.slug || story.id}`,
    "#Pakistan #PakistanNews #Sachhh #MediaLiteracy #FactCheck #News",
  ].join("\n\n");
}

async function uploadLitterbox(filePath) {
  const form = new FormData();
  form.append("reqtype", "fileupload");
  form.append("time", "72h");
  form.append("fileToUpload", new Blob([fs.readFileSync(filePath)], { type: "video/mp4" }), path.basename(filePath));
  const res = await fetch("https://litterbox.catbox.moe/resources/internals/api.php", { method: "POST", body: form });
  const text = (await res.text()).trim();
  if (!text.startsWith("https://")) throw new Error(`Upload failed: ${text.slice(0, 200)}`);
  return text;
}

// ── main ──
const picked = await pickStory();
if (!picked) { console.log("No suitable story for a reel right now."); process.exit(0); }
const { story, coverages } = picked;
console.log(`Story: ${story.title} (${story.topic}, score ${story.editorial_score})`);

let factCheck = null;
try {
  const r = await fetch(`${SUPABASE}/functions/v1/fact-check-match`, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: PUBLISHABLE, Authorization: `Bearer ${PUBLISHABLE}` },
    body: JSON.stringify({ story_id: story.id }),
  });
  const m = (await r.json()).matches?.[0];
  if (m) factCheck = { publisher: m.publisher, rating: m.rating && m.rating.length <= 24 ? m.rating : null };
} catch { /* optional */ }

fs.mkdirSync(STORY_PUBLIC, { recursive: true });
const track = MUSIC_TRACKS[new Date().getDate() % MUSIC_TRACKS.length];
let musicFile = null;
if (fs.existsSync(path.join(MUSIC_DIR, track))) {
  fs.copyFileSync(path.join(MUSIC_DIR, track), path.join(STORY_PUBLIC, "music.mp3"));
  musicFile = "music.mp3";
}

const props = buildProps(story, coverages, loadOutletDirectory(), factCheck, musicFile);
const caption = buildCaption(story, props);
const slug = (story.slug || story.id).slice(0, 60);
const out = path.join(OUT_DIR, `story-${slug}.mp4`);

console.log("Bundling...");
const serveUrl = await bundle({ entryPoint: STORY_ENTRY, publicDir: STORY_PUBLIC });
const browserExecutable = fs.existsSync(CHROME) ? CHROME : undefined;
const composition = await selectComposition({ serveUrl, id: "StoryReel", inputProps: props, browserExecutable, chromiumOptions: { gl: "angle" } });
await renderMedia({
  composition, serveUrl, codec: "h264", outputLocation: out, inputProps: props,
  browserExecutable, chromiumOptions: { gl: "angle" }, concurrency: 4,
  onProgress: ({ progress }) => process.stdout.write(`\r  rendering ${Math.round(progress * 100)}%   `),
});
fs.writeFileSync(out.replace(/\.mp4$/, ".json"), JSON.stringify({ story_id: story.id, props, caption, out, rendered: new Date().toISOString() }, null, 2));
console.log(`\n✓ ${out}\n\nCaption:\n${caption}\n`);

if (!GO) { console.log("[render only] pass --go to post."); process.exit(0); }

const admin = JSON.parse(fs.readFileSync(CREDS, "utf8")).sach.admin_secret;
console.log("Uploading...");
const videoUrl = await uploadLitterbox(out);
console.log(`Posting ${videoUrl} ...`);
const res = await fetch(`${SUPABASE}/functions/v1/post-reel`, {
  method: "POST",
  headers: { "Content-Type": "application/json", "x-sach-admin": admin },
  body: JSON.stringify({ video_url: videoUrl, caption, story_id: story.id }),
});
const result = await res.json();
console.log(JSON.stringify(result));
if (result.success) {
  let posted = [];
  try { posted = JSON.parse(fs.readFileSync(POSTED, "utf8")); } catch { /* first */ }
  posted.unshift({ story_id: story.id, ig_media_id: result.ig_media_id, permalink: result.permalink, posted_at: new Date().toISOString() });
  fs.writeFileSync(POSTED, JSON.stringify(posted.slice(0, 200), null, 2));
} else {
  process.exit(1);
}
