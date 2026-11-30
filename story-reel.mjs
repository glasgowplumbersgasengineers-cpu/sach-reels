// story-reel.mjs — renders a "who reported it" reel from live SACH data and,
// with --go, posts it to Instagram via the SACH post-reel function.
// Free stack: Remotion render on this PC; the post-reel function parks the video
// in Supabase storage only until Instagram fetches it, using the server-held token. No TV footage (no copyright risk).
//   node story-reel.mjs            render only (out/story-*.mp4 + .json)
//   node story-reel.mjs --go       render and post
import { bundle } from "@remotion/bundler";
import { renderMedia, selectComposition } from "@remotion/renderer";
import fs from "fs";
import os from "os";
import path from "path";
import { spawnSync } from "child_process";
import { ROOT, OUT_DIR, STATE_DIR, CHROME } from "./config.mjs";

const SUPABASE = "https://ravxdhdlvsnmcywhoczb.supabase.co";
const PUBLISHABLE = "sb_publishable_8n_AsELzjF9yWiBk216O7w_fet8fmev";
const CREDS = "D:/master-credentials.json";
const SACH_SRC = fs.existsSync("D:/SACH/src/data") ? "D:/SACH/src/data" : path.join(ROOT, "assets", "data");
const MUSIC_DIR = fs.existsSync("D:/1ps-motion-studio/music/pixabay") ? "D:/1ps-motion-studio/music/pixabay" : path.join(ROOT, "assets", "music");
const MUSIC_TRACKS = ["corporate-minimal-164833.mp3", "modern-classical-warm-617623.mp3", "ambient-soft-495878.mp3", "corporate-technology-602443.mp3"];
const STORY_ENTRY = path.join(ROOT, "remotion", "story", "index.ts");
const STORY_PUBLIC = path.join(ROOT, "remotion", "story", "public");
const POSTED = path.join(STATE_DIR, "story-reels-posted.json");
const GO = process.argv.includes("--go");
const VOICE = !process.argv.includes("--no-voice");
// af_heart = calm, natural American-English female — replaces the British
// bm_george voice the audience found too stiff.
const VOICE_NAME = "af_heart";

const JUNK = /\b(?:price in pakistan|specifications?|exchange rates?|currency rates?|gold (?:price|rate)s?|weather|forecast|cricket|psl|match)\b|\bdollar at rs/i;

async function rest(pathAndQuery) {
  const res = await fetch(`${SUPABASE}/rest/v1/${pathAndQuery}`, { headers: { apikey: PUBLISHABLE, Authorization: `Bearer ${PUBLISHABLE}` } });
  if (!res.ok) throw new Error(`REST ${res.status}: ${await res.text()}`);
  return res.json();
}

function loadOutletDirectory() {
  const dir = {};
  // Names for every scraped outlet; leanings only from the site's published ratings.
  const scraperPath = "D:/SACH/supabase/functions/scrape-news/index.ts";
  if (fs.existsSync(scraperPath)) {
    const scraper = fs.readFileSync(scraperPath, "utf8");
    for (const m of scraper.matchAll(/\{ id: "([^"]+)", name: "([^"]+)"/g)) dir[m[1]] = { name: m[2], leaning: "unknown" };
  }
  for (const f of ["sources.ts", "international-sources.ts"]) {
    const p = path.join(SACH_SRC, f);
    if (!fs.existsSync(p)) continue;
    const txt = fs.readFileSync(p, "utf8");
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
  const stories = await rest(`stories?select=id,title,topic,slug,published_at,editorial_score,importance_score,editorial_flag,image_url,ai_summary,key_points&published_at=gte.${since}&editorial_score=gte.7&order=editorial_score.desc,importance_score.desc&limit=40`);
  const reeled = new Set((await rest("reel_posts?select=story_id")).map((r) => r.story_id));
  let local = [];
  try { local = JSON.parse(fs.readFileSync(POSTED, "utf8")); } catch { /* none yet */ }
  local.forEach((p) => reeled.add(p.story_id));

  const candidates = stories.filter((s) => !s.editorial_flag && !reeled.has(s.id) && !JUNK.test(s.title) && s.topic !== "Sports");
  if (!candidates.length) return null;
  const ids = candidates.map((s) => s.id).join(",");
  const covs = await rest(`coverages?select=story_id,source_id,published_at,url,headline&story_id=in.(${ids})`);
  const byStory = {};
  for (const c of covs) (byStory[c.story_id] ??= []).push(c);
  const score = (s) => new Set((byStory[s.id] || []).map((c) => c.source_id)).size * 10 + s.editorial_score;
  candidates.sort((a, b) => score(b) - score(a));
  const story = candidates[0];
  return { story, coverages: byStory[story.id] || [] };
}

function buildProps(story, coverages, outletDir, factCheck, musicFile) {
  const firstBySource = new Map();
  const headlineBySource = new Map();
  for (const c of coverages) {
    const t = c.published_at ? Date.parse(c.published_at) : Infinity;
    if (!firstBySource.has(c.source_id) || t < firstBySource.get(c.source_id)) {
      firstBySource.set(c.source_id, t);
      if (c.headline) headlineBySource.set(c.source_id, c.headline);
    }
  }
  const ordered = [...firstBySource.entries()].sort((a, b) => a[1] - b[1]);
  const t0 = ordered[0]?.[1] ?? Date.now();
  const outlets = ordered.map(([id, t]) => {
    const info = outletDir[id] || { name: prettyId(id), leaning: "unknown" };
    const hl = headlineBySource.get(id) || null;
    return {
      name: info.name,
      leaning: info.leaning,
      delayLabel: ordered.length > 1 && Number.isFinite(t) ? delayLabel(t - t0) : null,
      // Outlet's own headline (may differ from the main story title)
      outletHeadline: hl && hl !== story.title ? hl.slice(0, 100) : null,
    };
  });

  // Build summary text: prefer key_points array, fall back to ai_summary
  let summaryText = null;
  const kp = story.key_points;
  if (Array.isArray(kp) && kp.length) {
    summaryText = kp.slice(0, 3).map((p, i) => `${i + 1}. ${p}`).join("  ");
  } else if (story.ai_summary) {
    summaryText = story.ai_summary.slice(0, 220);
  }

  return {
    headline: story.title.length > 120 ? story.title.slice(0, 117) + "…" : story.title,
    summaryText,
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


const NUM = ["zero", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"];
const speak = (t) => t
  .replace(/[“”"‘’]/g, "")
  .replace(/\bRs\.?\s?(\d[\d,.]*)(?:\s*(bn|billion|mn|million|crore|lakh|trillion)\b)?/gi, (_, n, unit) => `${n}${unit ? " " + ({ bn: "billion", mn: "million" }[unit.toLowerCase()] ?? unit) : ""} rupees`)
  .replace(/\$(\d[\d,.]*)(?:\s*(bn|billion|mn|million)\b)?/gi, (_, n, unit) => `${n}${unit ? " " + ({ bn: "billion", mn: "million" }[unit.toLowerCase()] ?? unit) : ""} dollars`)
  .replace(/\s+/g, " ").replace(/[.!?:;,\s]+$/, "");
const lowerFirst = (t) => (/^[A-Z][a-z]/.test(t) ? t[0].toLowerCase() + t.slice(1) : t);
const listJoin = (a) => (a.length <= 1 ? a.join("") : `${a.slice(0, -1).join(", ")} and ${a[a.length - 1]}`);

function narration(props) {
  const n = props.totalOutlets;
  const names = props.outlets.map((o) => o.name);

  // Hook: grab the first key point or first sentence of summary as a punchy opener.
  let hookLine;
  if (props.summaryText) {
    // Pull just the first key point (before "  2." or period after 60 chars)
    const first = props.summaryText.replace(/^\d+\.\s*/, "").split(/\.\s+|\s{2,}/)[0];
    hookLine = first.length > 20 ? speak(first) : speak(props.headline);
  } else {
    hookLine = speak(props.headline);
  }
  hookLine = hookLine.slice(0, 140);

  // Head: what happened (summary or headline)
  let headLine;
  if (props.summaryText) {
    // Take first two sentences / key points
    const pts = props.summaryText.replace(/^\d+\.\s*/, "").split(/\.\s+|\s{2,}|\d+\.\s+/).filter(Boolean).slice(0, 2);
    headLine = pts.map(speak).join(". ") + ".";
  } else {
    headLine = speak(props.headline) + ".";
  }

  // Who/what scene: what each outlet specifically said
  let whoLine;
  const withHl = props.outlets.slice(0, 4).filter((o) => o.outletHeadline);
  if (withHl.length >= 2) {
    whoLine = withHl.slice(0, 3).map((o) =>
      `${o.name} says: ${speak(o.outletHeadline)}.`
    ).join("  ");
  } else if (n > 1) {
    whoLine = `${names[0]} broke the story. ${n > 5 ? names.slice(1, 4).join(", ") + " and others" : listJoin(names.slice(1, 4))} followed.`;
  } else {
    whoLine = `${names[0]} is the only outlet covering this so far.`;
  }

  const seg = {
    hook: hookLine,
    head: headLine,
    who: whoLine,
    cta: "See every side of Pakistan's news. Check any WhatsApp forward for free at such dot com slash app.",
  };
  if (props.factCheck) {
    seg.fc = `This has been fact-checked by ${props.factCheck.publisher}.${props.factCheck.rating ? ` They rated it ${props.factCheck.rating}.` : ""}`;
  }
  return seg;
}

function addVoice(props) {
  const segments = narration(props);
  const segFile = path.join(STORY_PUBLIC, "segments.json");
  fs.writeFileSync(segFile, JSON.stringify(segments));
  let r = spawnSync("python", [path.join(ROOT, "tts_edge.py"), segFile, STORY_PUBLIC, "en-IN-PrabhatNeural"], { encoding: "utf8" });
  let ext = "mp3";
  let line = (r.stdout || "").trim().split(/\r?\n/).pop();
  let durations;
  try {
    durations = JSON.parse(line);
  } catch {
    console.log(`edge-tts failed (${(r.stderr || "").slice(-200)}), falling back to kokoro`);
    r = spawnSync("python", ["-I", path.join(ROOT, "tts_kokoro.py"), segFile, STORY_PUBLIC, VOICE_NAME], { encoding: "utf8" });
    ext = "wav";
    line = (r.stdout || "").trim().split(/\r?\n/).pop();
    try { durations = JSON.parse(line); } catch { console.log(`voice failed, rendering without: ${(r.stderr || "").slice(-300)}`); return props; }
  }
  const MIN = { hook: 75, head: 150, who: 150, fc: 105, cta: 120 };
  const sceneFrames = {}, voice = {};
  for (const [k, sec] of Object.entries(durations)) {
    sceneFrames[k] = Math.max(MIN[k] ?? 90, Math.ceil((sec + 0.7) * 30));
    voice[k] = `vo_${k}.${ext}`;
  }
  return { ...props, voice, sceneFrames };
}

// Real news photo for the reel: reject Google News logos, outlet favicons, and low-res thumbnails.
const BAD_PHOTO_RE = /(?:googleusercontent\.com|news\.google\.com|gstatic\.com|favicon|logo|placeholder|default[-_]image|brand[-_]banner|share[-_]card|og[-_]default|wp-content\/themes)/i;

async function fetchPhoto(story, coverages) {
  const candidates = [];
  if (story.image_url && !BAD_PHOTO_RE.test(story.image_url)) candidates.push(story.image_url);
  for (const c of coverages.slice(0, 6)) {
    if (!c.url || c.url.includes("news.google.com") || c.url.includes("bing.com/news")) continue;
    try {
      const html = await (await fetch(c.url, { headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(8000) })).text();
      const m = html.match(/<meta[^>]+(?:property|name)=["'](?:og:image|twitter:image)["'][^>]+content=["']([^"']+)["']/i)
        || html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["'](?:og:image|twitter:image)["']/i);
      if (m) {
        const resolved = new URL(m[1].replace(/&amp;/g, "&"), c.url).href;
        if (!BAD_PHOTO_RE.test(resolved)) candidates.push(resolved);
      }
    } catch { /* next */ }
  }
  for (const src of candidates) {
    const inner = src.includes("wsrv.nl/?url=") ? decodeURIComponent(new URL(src).searchParams.get("url") || "") : src;
    if (!inner.startsWith("http") || BAD_PHOTO_RE.test(inner)) continue;
    try {
      const res = await fetch(`https://wsrv.nl/?url=${encodeURIComponent(inner)}&w=1080&h=1920&fit=cover&output=jpg&q=88`, { signal: AbortSignal.timeout(15000) });
      const buf = Buffer.from(await res.arrayBuffer());
      if (res.ok && (res.headers.get("content-type") || "").startsWith("image/") && buf.length > 65_000) {
        fs.writeFileSync(path.join(STORY_PUBLIC, "photo.jpg"), buf);
        return "photo.jpg";
      }
    } catch { /* next */ }
  }
  return null;
}

async function publish(out, caption, storyId) {
  const admin = process.env.SACH_ADMIN_SECRET || JSON.parse(fs.readFileSync(CREDS, "utf8")).sach.admin_secret;
  console.log(`Uploading + posting (${Math.round(fs.statSync(out).size / 1024)} KB)...`);
  const res = await fetch(`${SUPABASE}/functions/v1/post-reel`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-sach-admin": admin },
    body: JSON.stringify({ video_base64: fs.readFileSync(out).toString("base64"), caption, story_id: storyId }),
  });
  const result = await res.json();
  console.log(JSON.stringify(result));
  if (!result.success) process.exit(1);
  let posted = [];
  try { posted = JSON.parse(fs.readFileSync(POSTED, "utf8")); } catch { /* first */ }
  posted.unshift({ story_id: storyId, ig_media_id: result.ig_media_id, permalink: result.permalink, posted_at: new Date().toISOString() });
  fs.writeFileSync(POSTED, JSON.stringify(posted.slice(0, 200), null, 2));
}

// Post an already-rendered (approved) reel:  node story-reel.mjs --post out/story-x.json
const postIdx = process.argv.indexOf("--post");
if (postIdx > -1) {
  const meta = JSON.parse(fs.readFileSync(process.argv[postIdx + 1], "utf8"));
  await publish(meta.out, meta.caption, meta.story_id);
  process.exit(0);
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
fs.mkdirSync(OUT_DIR, { recursive: true });
fs.mkdirSync(STATE_DIR, { recursive: true });
const track = MUSIC_TRACKS[new Date().getDate() % MUSIC_TRACKS.length];
let musicFile = null;
if (fs.existsSync(path.join(MUSIC_DIR, track))) {
  fs.copyFileSync(path.join(MUSIC_DIR, track), path.join(STORY_PUBLIC, "music.mp3"));
  musicFile = "music.mp3";
}

for (const f of fs.readdirSync(STORY_PUBLIC)) if (f.startsWith("vo_")) fs.rmSync(path.join(STORY_PUBLIC, f));
fs.rmSync(path.join(STORY_PUBLIC, "photo.jpg"), { force: true });
const photo = await fetchPhoto(story, coverages);
console.log(photo ? "Using news photo from the story/article" : "No usable photo; text-only background");
let props = { ...buildProps(story, coverages, loadOutletDirectory(), factCheck, musicFile), photo };
if (VOICE) { console.log("Generating narration..."); props = addVoice(props); }
const caption = buildCaption(story, props);
const slug = (story.slug || story.id).slice(0, 60);
const out = path.join(OUT_DIR, `story-${slug}.mp4`);

console.log("Bundling...");
const serveUrl = await bundle({ entryPoint: STORY_ENTRY, publicDir: STORY_PUBLIC });
const browserExecutable = fs.existsSync(CHROME) ? CHROME : undefined;
const composition = await selectComposition({ serveUrl, id: "StoryReel", inputProps: props, browserExecutable, chromiumOptions: { gl: "angle" } });
await renderMedia({
  composition, serveUrl, codec: "h264", outputLocation: out, inputProps: props,
  browserExecutable, chromiumOptions: { gl: "angle" }, concurrency: Math.min(4, os.cpus().length),
  onProgress: ({ progress }) => process.stdout.write(`\r  rendering ${Math.round(progress * 100)}%   `),
});
fs.writeFileSync(out.replace(/\.mp4$/, ".json"), JSON.stringify({ story_id: story.id, props, caption, out, rendered: new Date().toISOString() }, null, 2));
console.log(`\n✓ ${out}\n\nCaption:\n${caption}\n`);

if (!GO) { console.log("[render only] pass --go to post."); process.exit(0); }

await publish(out, caption, story.id);
