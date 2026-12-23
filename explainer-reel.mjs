// explainer-reel.mjs — scene-by-scene explainer reel from live SACH data.
//   node explainer-reel.mjs                    render the best story right now (out/explainer-*.mp4)
//   node explainer-reel.mjs --story <id>       render a specific story
//   node explainer-reel.mjs --go               render and post to Instagram
//   node explainer-reel.mjs --post out/x.json  post an already-rendered reel
//   node explainer-reel.mjs --story <id> --script scripts-by-hand/x.json   use a hand-written script
import { bundle } from "@remotion/bundler";
import { renderMedia, renderStill, selectComposition } from "@remotion/renderer";
import fs from "fs";
import os from "os";
import path from "path";
import { spawnSync } from "child_process";
import { ROOT, OUT_DIR, STATE_DIR, CHROME, FPS } from "./config.mjs";
import { SUPABASE, pickStory, loadOutletDirectory, buildOutlets, fetchPhoto } from "./lib/story-data.mjs";
import { fetchPakistanTrends, fetchInstagramLearnings, formatLearningsForPrompt } from "./lib/learn-ig.mjs";
import { writeScript, fullMaterial } from "./lib/reel-script.mjs";
import { checkRules, aiReview } from "./lib/reel-qa.mjs";
import { extractiveScript } from "./lib/extractive-script.mjs";
import { buildMaps } from "./lib/reel-maps.mjs";
import { buildHashtags } from "./lib/hashtags.mjs";
import { collectImages } from "./lib/images.mjs";

// ANGLE is the right GL backend on Windows; on Linux (GitHub Actions) let Remotion pick.
const GL = process.platform === "win32" ? { gl: "angle" } : {};
const ENTRY = path.join(ROOT, "remotion", "explainer", "index.ts");
const PUBLIC = path.join(ROOT, "remotion", "explainer", "public");
const POSTED = path.join(STATE_DIR, "story-reels-posted.json");
const GEOCACHE = path.join(STATE_DIR, "geocache.json");
const CREDS = "D:/master-credentials.json";
const MUSIC_DIR = fs.existsSync("D:/1ps-motion-studio/music/pixabay") ? "D:/1ps-motion-studio/music/pixabay" : path.join(ROOT, "assets", "music");
const MUSIC_TRACKS = ["corporate-minimal-164833.mp3", "modern-classical-warm-617623.mp3", "ambient-soft-495878.mp3", "corporate-technology-602443.mp3"];
const VOICE = "en-US-AndrewMultilingualNeural"; // speed is set in tts_words.py
const arg = (name) => { const i = process.argv.indexOf(name); return i > -1 ? process.argv[i + 1] : null; };

// Reels alternate between two Instagram accounts while we test a fresh one. The server decides
// whose turn it is, so the handle on the end card matches the account it is posted to.
async function nextAccount() {
  try {
    const admin = process.env.SACH_ADMIN_SECRET || JSON.parse(fs.readFileSync(CREDS, "utf8")).sach.admin_secret;
    const res = await fetch(`${SUPABASE}/functions/v1/post-reel`, { method: "POST", headers: { "Content-Type": "application/json", "x-sach-admin": admin }, body: JSON.stringify({ next_account: true }), signal: AbortSignal.timeout(20000) });
    const r = await res.json();
    if (r.account && r.handle) return r;
  } catch { /* use the main account */ }
  return { account: "main", handle: "sachhh.news" };
}

async function publish(out, caption, storyId, cover, account) {
  const admin = process.env.SACH_ADMIN_SECRET || JSON.parse(fs.readFileSync(CREDS, "utf8")).sach.admin_secret;
  console.log(`Uploading + posting (${Math.round(fs.statSync(out).size / 1024)} KB)...`);
  // The video goes straight to storage: sending it through the function ran it out of memory at 11 MB.
  const call = async (body) => {
    const r = await fetch(`${SUPABASE}/functions/v1/post-reel`, { method: "POST", headers: { "Content-Type": "application/json", "x-sach-admin": admin }, body: JSON.stringify(body) });
    const text = await r.text();
    try { return JSON.parse(text); } catch { return { error: `${r.status} ${text.slice(0, 200)}` }; }
  };
  const up = await call({ upload: true });
  if (!up.url) throw new Error(`no upload link: ${JSON.stringify(up)}`);
  const put = await fetch(up.url, { method: "PUT", headers: { "Content-Type": "video/mp4" }, body: fs.readFileSync(out) });
  if (!put.ok) throw new Error(`upload failed: ${put.status}`);
  const result = await call({
    caption, temp_video: up.path, story_id: storyId, account, check_only: process.argv.includes("--check") || undefined,
    ...(cover && fs.existsSync(cover) ? { cover_base64: fs.readFileSync(cover).toString("base64") } : {}),
  });
  console.log(JSON.stringify(result));
  if (!result.success) process.exit(1);
  let posted = [];
  try { posted = JSON.parse(fs.readFileSync(POSTED, "utf8")); } catch { /* first */ }
  posted.unshift({ story_id: storyId, ig_media_id: result.ig_media_id, permalink: result.permalink, posted_at: new Date().toISOString() });
  fs.writeFileSync(POSTED, JSON.stringify(posted.slice(0, 200), null, 2));
}

// On every reel. Never say "no human involved": some posts are checked by a person.
const DISCLAIMER = "ℹ️ Made by AI from public news reports. Bias ratings are our AI's opinion and can be wrong. We are not linked to any outlet, party or government, and no offence is meant. Spot a mistake? Message us and we will fix it.";

function buildCaption(story, scenes, outlets, hook) {
  const same = (a, b) => a.toLowerCase().replace(/[^a-z0-9]/g, "") === b.toLowerCase().replace(/[^a-z0-9]/g, "");
  const facts = scenes.filter((s) => !["end", "outlets", "headlines"].includes(s.visual.type) && !same(s.say, hook)).map((s) => (/[.!?]$/.test(s.say) ? s.say : `${s.say}.`));
  const names = outlets.slice(0, 4).map((o) => o.name);
  return [
    `${/[.!?]$/.test(hook) ? hook : `${hook}.`} No spin. 👇`,
    facts.join(" "),
    `🗞 Reported by: ${names.join(", ")}${outlets.length > names.length ? ` + ${outlets.length - names.length} more` : ""}. Claims are as reported by these outlets and the people quoted.`,
    `🔗 Every outlet's version: sachhh.com/story/${story.slug || story.id}`,
    `✅ Check any WhatsApp forward free: sachhh.com/app`,
    "Follow for every side of Pakistan's news. Share it with someone who only sees one side.",
    DISCLAIMER,
    `${buildHashtags(story.title || "", story.topic || "")} #Reels`,
  ].join("\n\n");
}

// Narration per scene with word timings; scene length follows the voice.
function addVoice(scenes) {
  const input = scenes.map((s, i) => ({ key: `s${i}`, text: s.say }));
  const inFile = path.join(PUBLIC, "scenes.json");
  fs.writeFileSync(inFile, JSON.stringify(input));
  const r = spawnSync("python", [path.join(ROOT, "tts_words.py"), inFile, PUBLIC, VOICE], { encoding: "utf8", cwd: ROOT });
  const line = (r.stdout || "").trim().split(/\r?\n/).pop();
  let tts;
  try { tts = JSON.parse(line); } catch { throw new Error(`voice failed: ${(r.stderr || "").slice(-400)}`); }
  return scenes.map((s, i) => {
    const t = tts[`s${i}`];
    // Clips are cut mid-pause from one continuous take, so play each clip whole.
    const spoken = Math.max(t.duration || 0, t.words.length ? t.words[t.words.length - 1].e : 0);
    const min = s.visual.type === "map" ? 2.1 : 1.3;
    const tail = s.visual.type === "end" ? 1.1 : 0;
    return { ...s, vo: t.file, words: t.words, frames: Math.ceil(Math.max(min, spoken + tail) * FPS) };
  });
}

// ── post a rendered reel ──
const postFile = arg("--post");
if (postFile) {
  const meta = JSON.parse(fs.readFileSync(postFile, "utf8"));
  if (!meta.account) throw new Error("no account in the reel file: refusing to guess where to post");
  await publish(meta.out, meta.caption, meta.story_id, meta.cover, meta.account);
  process.exit(0);
}

// ── render ──
// Try up to 3 stories: a story whose script can't pass the fact check is skipped, not posted.
const outletDir = loadOutletDirectory(ROOT);
// Stories the quality gate turned down recently are not retried.
const REJECTED = path.join(STATE_DIR, "story-reels-rejected.json");
let rejected = [];
try { rejected = JSON.parse(fs.readFileSync(REJECTED, "utf8")).filter((r) => Date.now() - Date.parse(r.at) < 48 * 3600 * 1000); } catch { /* none yet */ }
function reject(id, title, reasons) {
  rejected.unshift({ story_id: id, title, reasons, at: new Date().toISOString() });
  fs.writeFileSync(REJECTED, JSON.stringify(rejected.slice(0, 100), null, 2));
}
const [pkTrends, igInsights] = await Promise.all([fetchPakistanTrends(), fetchInstagramLearnings()]);
const learnings = formatLearningsForPrompt(igInsights, pkTrends);
if (pkTrends.length) console.log(`PK Trends (${pkTrends.length}): ${pkTrends.slice(0, 6).join(", ")}`);
if (igInsights?.account?.followers_count) console.log(`IG @${igInsights.account.username}: ${igInsights.account.followers_count} followers, avg reel views ${igInsights.summary?.avgReelViews ?? "?"}, avg watch ${igInsights.summary?.avgReelWatchSec ?? "?"}s`);

// Quality gate, part 1 (before spending minutes on rendering): hard rules + AI editor.
async function scriptGate(story, written, material) {
  let reasons = checkRules({ scenes: written.scenes, material });
  let review = await aiReview({ story, scenes: written.scenes });
  // The editor names problem lines: drop those and check again once.
  if (!reasons.length && review.ran && (review.verdict === "block" || review.score < 6)) {
    const facts = written.scenes.filter((x) => !["outlets", "headlines", "end"].includes(x.visual.type));
    const bad = new Set(review.problems.flatMap((p) => [...String(p).matchAll(/\bline\s*(\d+)|^\s*(\d+)\s*[:.)\-]/gi)].map((m) => Number(m[1] || m[2]) - 1)));
    if (bad.size && facts.length - bad.size >= 3) {
      console.log(`  editor flagged lines ${[...bad].map((i) => i + 1).join(", ")}: dropping them`);
      const drop = new Set([...bad].map((i) => facts[i]).filter(Boolean));
      written = { ...written, scenes: written.scenes.filter((x) => !drop.has(x)) };
      reasons = checkRules({ scenes: written.scenes, material });
      review = await aiReview({ story, scenes: written.scenes });
    }
  }
  console.log(`Quality check (${written.model}): rules ${reasons.length ? "FAILED" : "ok"}; AI editor ${review.ran ? `${review.verdict} ${review.score}/10` : "not available"}`);
  for (const r of reasons) console.log(`  rule: ${r}`);
  for (const p of review.problems || []) console.log(`  editor: ${p}`);
  const ok = !reasons.length && !(review.ran && (review.verdict === "block" || review.score < 6));
  return { ok, written, reasons: [...reasons, ...(review.problems || [])] };
}

const tried = new Set(arg("--story") ? [] : rejected.map((r) => r.story_id));
let story, coverages, outlets, hasPhoto, written;
for (let attempt = 0; attempt < (arg("--story") ? 1 : 3) && !written; attempt++) {
  const picked = await pickStory(POSTED, arg("--story"), tried, { trends: pkTrends, topTopics: igInsights?.topTopics || [] });
  if (!picked) break;
  ({ story, coverages } = picked);
  tried.add(story.id);
  console.log(`Story: ${story.title} (${story.topic}, importance ${story.importance_score}, ${coverages.length} articles)`);
  fs.mkdirSync(PUBLIC, { recursive: true });
  for (const f of fs.readdirSync(PUBLIC)) fs.rmSync(path.join(PUBLIC, f), { force: true });
  outlets = buildOutlets(coverages, outletDir);
  // No photos at all (owner): photo beats become a branded grid card, cover is a grid design.
  hasPhoto = process.env.REEL_PHOTOS === "1" ? await fetchPhoto(story, coverages, path.join(PUBLIC, "photo.jpg")) : false;
  console.log(`Outlets: ${outlets.length} · photo: ${hasPhoto ? "yes" : "no"}`);
  // No AI left today means no reel in this slot. The script made only of the outlets' own
  // sentences reads badly on screen, so it is off unless REEL_ALLOW_NO_AI=1.
  const material = fullMaterial(story, coverages, outletDir);
  const why = [];
  const notes = () => `\n\nYOUR LAST SCRIPT FOR THIS STORY WAS REFUSED. Write a new one that fixes this:\n- ${why.join("\n- ")}`;
  const writers = [
    ...(process.env.REEL_NO_AI ? [] : [["AI script", () => writeScript(story, coverages, outletDir, outlets, hasPhoto, learnings)],
      ["AI script, second try", () => { if (!why.length) throw new Error("no notes to fix"); return writeScript(story, coverages, outletDir, outlets, hasPhoto, learnings + notes()); }]]),
    ...(process.env.REEL_ALLOW_NO_AI !== "1" ? [] : [["No-AI script", () => extractiveScript(story, coverages, outletDir, outlets, hasPhoto)]]),
  ];
  const byHand = arg("--script") ? JSON.parse(fs.readFileSync(arg("--script"), "utf8")) : null;
  if (byHand) { written = { ...byHand, model: "by hand", captionHook: byHand.scenes[0].say }; for (const x of checkRules({ scenes: byHand.scenes, material })) console.log(`  check by eye: ${x}`); break; }
  for (const [name, write] of writers) {
    try { written = await write(); }
    catch (e) { console.log(`${name} not possible for this story: ${String(e.message).slice(0, 160)}`); continue; }
    const gate = await scriptGate(story, written, material);
    if (gate.ok) { written = gate.written; break; }
    why.push(...gate.reasons);
    written = null;
  }
  if (!written && why.length) reject(story.id, story.title, why);
}
if (!written) { console.log("No story right now that passes the quality rules (3+ outlets, enough clear reporting)."); process.exit(0); }
const { scenes: drafted, captionHook, model, coverWord, coverStamp, coverSub } = written;
// "Same story, their headlines": each outlet's own headline, when they differ.
{
  const words = (t) => new Set(String(t).toLowerCase().replace(/[^\p{L}\p{N} ]/gu, " ").split(/\s+/).filter((w) => w.length > 3));
  const similar = (a, b) => { const A = words(a), B = words(b); return A.size && B.size ? [...A].filter((w) => B.has(w)).length / Math.min(A.size, B.size) : 0; };
  const rows = [];
  for (const o of outlets) {
    const h = String(o.headline || "").replace(/\s+/g, " ").trim();
    if (h.length < 25 || h.length > 120 || / - [A-Z][\w .]+$/.test(h) || rows.some((r) => similar(r.headline, h) > 0.6)) continue;
    rows.push({ outlet: o.name, headline: h, leaning: o.leaning });
    if (rows.length === 3) break;
  }
  if (rows.length >= 3 && !written.caption) {
    // One coverage scene per reel: real headlines side by side replace the outlet list.
    const at = drafted.findIndex((s) => s.visual.type === "outlets");
    if (at > -1) drafted.splice(at, 1);
    drafted.splice(drafted.length - 1, 0, { say: `Now watch how ${rows.length} different outlets framed this exact same story.`, highlight: ["different", "framed"], source: "OUTLETS' OWN HEADLINES", visual: { type: "headlines", items: rows } });
  }
}
console.log(`Script (${model}): ${drafted.length} scenes`);
drafted.forEach((s, i) => console.log(`  ${String(i + 1).padStart(2)} [${s.visual.type}] ${s.say}`));

const mapped = await buildMaps(drafted, GEOCACHE, PUBLIC);
const maps = {};
mapped.forEach((s, i) => { if (s.visual.type === "map") { maps[i] = s.visual.shapes; delete s.visual.shapes; } });
if (Object.keys(maps).length) fs.writeFileSync(path.join(PUBLIC, "maps.json"), JSON.stringify(maps));

console.log("Generating narration...");
const scenes = addVoice(mapped);

const track = MUSIC_TRACKS[new Date().getDate() % MUSIC_TRACKS.length];
let music = null;
if (fs.existsSync(path.join(MUSIC_DIR, track))) { fs.copyFileSync(path.join(MUSIC_DIR, track), path.join(PUBLIC, "music.mp3")); music = "music.mp3"; }

console.log("Collecting photos...");
let gallery = { images: [], credits: [] };
// Auto-picked photo montage is OFF by default: a script cannot see what is in a photo, so
// it sometimes picks unrelated people. Only the story's own news photo is used (hook + cover).
// REEL_PHOTOS=1 turns the montage back on.
if (process.env.REEL_PHOTOS === "1") {
  try { gallery = await collectImages(story, coverages, scenes, PUBLIC, 30); } catch (e) { console.log(`photo collection failed: ${e.message}`); }
}
console.log(`Photos: ${gallery.images.length}`);

const target = await nextAccount();
console.log(`Account: @${target.handle}`);
const props = {
  handle: target.handle,
  images: gallery.images.length >= 4 ? gallery.images : undefined,
  scenes, outlets, totalOutlets: outlets.length, music,
  photo: hasPhoto ? "photo.jpg" : null,
  mapsFile: Object.keys(maps).length ? "maps.json" : null,
  dateLabel: new Date(written.date || story.published_at).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }),
};
const caption = written.caption || buildCaption(story, scenes, outlets, captionHook) + (gallery.credits.length ? `

📷 Photos: news outlets' coverage; CC images by ${gallery.credits.slice(0, 4).join(", ")}${gallery.credits.length > 4 ? " and others" : ""}.` : "");
const slug = (story.slug || story.id).slice(0, 60);
const out = path.join(OUT_DIR, `explainer-${slug}.mp4`);

console.log("Bundling...");
const serveUrl = await bundle({ entryPoint: ENTRY, publicDir: PUBLIC });
const browserExecutable = fs.existsSync(CHROME) ? CHROME : undefined;
const composition = await selectComposition({ serveUrl, id: "Explainer", inputProps: props, browserExecutable, chromiumOptions: GL });
await renderMedia({
  composition, serveUrl, codec: "h264", outputLocation: out, inputProps: props,
  browserExecutable, chromiumOptions: GL, concurrency: Math.min(4, os.cpus().length),
  onProgress: ({ progress }) => process.stdout.write(`\r  rendering ${Math.round(progress * 100)}%   `),
});
// Branded grid cover (Instagram otherwise picks a frame, often the plain green end card).
const cover = out.replace(/\.mp4$/, ".cover.jpg");
try {
  // Derive punchy MYL-style cover stamp/sub fallbacks if no-AI mode ran.
  const firstStat = scenes.find((s) => s.visual.type === "stat");
  const fallbackStamp = firstStat
    ? `${firstStat.visual.value} ${String(firstStat.visual.label || "").split(" ")[0]}`.trim().slice(0, 20)
    : `${outlets.length} OUTLETS`;
  const coverProps = {
    headline: String(story.title).replace(/\s+/g, " ").trim().slice(0, 120),
    topic: story.topic || "Pakistan",
    dateLabel: props.dateLabel,
    photo: props.photo,
    outlets: outlets.length,
    names: outlets.map((o) => o.name),
    leanings: outlets.map((o) => o.leaning || "independent"),
    coverWord: coverWord || "",
    coverStamp: coverStamp || fallbackStamp,
    coverSub: coverSub || captionHook || String(story.title).replace(/\s+/g, " ").trim().slice(0, 68),
  };
  const coverComp = await selectComposition({ serveUrl, id: "Cover", inputProps: coverProps, browserExecutable, chromiumOptions: GL });
  await renderStill({ composition: coverComp, serveUrl, output: cover, inputProps: coverProps, imageFormat: "jpeg", jpegQuality: 90, browserExecutable, chromiumOptions: GL });
  console.log(`Cover: ${cover}`);
} catch (e) { console.log(`cover render failed, Instagram will pick a frame: ${e.message}`); }
// The cover: a satellite frame of this reel with the fact-checked opening line, safe in the grid crop.
{
  const { mapCover, splitLines } = await import("./lib/reel-cover.mjs");
  const m = scenes.findIndex((s) => s.visual.type === "map");
  const at = m < 0 ? null : (scenes.slice(0, m).reduce((n, s) => n + s.frames, 0) + scenes[m].frames * 0.7) / FPS;
  let made = false;
  for (const lines of written.cover ? [written.cover] : [3, 2, 4].map((n) => splitLines(captionHook, n))) {
    try { await mapCover({ video: out, at, lines, handle: target.handle, out: cover }); made = true; break; }
    catch (e) { console.log(`  cover with ${lines.length} lines: ${e.message}`); }
  }
  if (!made) { console.log("No cover fits the grid, not posting."); process.exit(1); }
  console.log("Cover: satellite, grid-safe");
}
// Instagram plays reels around -14 LUFS; bring the mix up to that without clipping.
const tmp = out.replace(/\.mp4$/, ".loud.mp4");
const ln = spawnSync("ffmpeg", ["-v", "error", "-y", "-i", out, "-af", "loudnorm=I=-14:TP=-1.5:LRA=11", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", tmp], { encoding: "utf8" });
if (ln.status === 0) fs.renameSync(tmp, out); else console.log(`loudness pass skipped: ${(ln.stderr || "").slice(-200)}`);
fs.writeFileSync(out.replace(/\.mp4$/, ".json"), JSON.stringify({ story_id: story.id, caption, out, cover, account: target.account, scenes: scenes.map(({ say, visual }) => ({ say, type: visual.type })), rendered: new Date().toISOString() }, null, 2));
console.log(`\n✓ ${out} (${(composition.durationInFrames / FPS).toFixed(1)}s)\n\nCaption:\n${caption}\n`);

// Quality gate, part 2: the finished video (length, black or frozen screen, silence, photos).
{
  const reasons = checkRules({ scenes, material: fullMaterial(story, coverages, outletDir), images: process.env.REEL_PHOTOS === "1" ? gallery.images : undefined, file: out });
  if (reasons.length) {
    console.log(`Quality check on the video FAILED, not posting:\n  ${reasons.join("\n  ")}`);
    reject(story.id, story.title, reasons);
    process.exit(0);
  }
  console.log("Quality check on the video: ok");
}
if (!process.argv.includes("--go")) { console.log("[render only] pass --go to post."); process.exit(0); }
await publish(out, caption, story.id, cover, target.account);
