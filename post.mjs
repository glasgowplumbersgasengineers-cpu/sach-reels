// post.mjs — Phase B publisher. Posts rendered reels to the SACH Instagram account.
// SAFETY: does nothing unless LIVE=true in .env AND --go is passed. Reuses the proven
// Catbox-upload + Graph API reel flow from content-engine/post-today.mjs.
// Rate-limit + dedup mirror SACH auto-post-instagram (one reel per >=2.5h, no repeats).
import fs from "fs";
import path from "path";
import https from "https";
import http from "http";
import { ROOT, OUT_DIR, STATE_DIR, loadEnv } from "./config.mjs";

const env = loadEnv();
const LIVE = (env.LIVE || "false").toLowerCase() === "true";
const GO = process.argv.includes("--go");
const POSTED = path.join(STATE_DIR, "posted.json");
const RATE_LIMIT_MS = 2.5 * 60 * 60 * 1000;

const HASHTAGS = "#Pakistan #PakistanNews #BreakingNews #SACH #Karachi #Lahore #Islamabad #PakistanPolitics #UrduNews #News";

function loadPosted() { try { return JSON.parse(fs.readFileSync(POSTED, "utf8")); } catch { return []; } }
function savePosted(a) { fs.writeFileSync(POSTED, JSON.stringify(a, null, 2)); }
function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

function httpReq(options, body) {
  return new Promise((resolve, reject) => {
    const lib = options.protocol === "http:" ? http : https;
    const req = lib.request(options, (res) => {
      let d = ""; res.on("data", (c) => (d += c));
      res.on("end", () => { try { resolve({ status: res.statusCode, body: JSON.parse(d) }); } catch { resolve({ status: res.statusCode, body: d }); } });
    });
    req.on("error", reject); if (body) req.write(body); req.end();
  });
}

async function uploadCatbox(filePath, mime) {
  const boundary = `----SACH${Date.now()}`;
  const buf = fs.readFileSync(filePath);
  const pre = Buffer.from(
    `--${boundary}\r\nContent-Disposition: form-data; name="reqtype"\r\n\r\nfileupload\r\n` +
    `--${boundary}\r\nContent-Disposition: form-data; name="time"\r\n\r\n72h\r\n` +
    `--${boundary}\r\nContent-Disposition: form-data; name="fileToUpload"; filename="${path.basename(filePath)}"\r\nContent-Type: ${mime}\r\n\r\n`
  );
  const suf = Buffer.from(`\r\n--${boundary}--\r\n`);
  const bodyBuf = Buffer.concat([pre, buf, suf]);
  const res = await httpReq({
    protocol: "https:", hostname: "litterbox.catbox.moe", path: "/resources/internals/api.php",
    method: "POST", headers: { "Content-Type": `multipart/form-data; boundary=${boundary}`, "Content-Length": bodyBuf.length },
  }, bodyBuf);
  if (typeof res.body === "string" && res.body.startsWith("https://")) return res.body.trim();
  throw new Error(`Catbox failed: ${JSON.stringify(res.body)}`);
}

async function igReel(igId, token, videoUrl, caption) {
  const params = new URLSearchParams({ media_type: "REELS", video_url: videoUrl, caption, access_token: token });
  const body = params.toString();
  const r = await httpReq({
    protocol: "https:", hostname: "graph.instagram.com", path: `/v19.0/${igId}/media`, method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", "Content-Length": Buffer.byteLength(body) },
  }, body);
  if (!r.body?.id) throw new Error(`Container: ${JSON.stringify(r.body)}`);
  const cid = r.body.id;
  for (let i = 0; i < 24; i++) {
    await sleep(5000);
    const s = await httpReq({ protocol: "https:", hostname: "graph.instagram.com", path: `/v19.0/${cid}?fields=status_code&access_token=${token}`, method: "GET", headers: {} }, null);
    const sc = s.body?.status_code;
    if (sc === "FINISHED") break;
    if (sc === "ERROR" || sc === "EXPIRED") throw new Error(`Reel processing ${sc}`);
    process.stdout.write(`  ⏳ ${sc}\n`);
  }
  const pub = new URLSearchParams({ creation_id: cid, access_token: token }).toString();
  const p = await httpReq({
    protocol: "https:", hostname: "graph.instagram.com", path: `/v19.0/${igId}/media_publish`, method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", "Content-Length": Buffer.byteLength(pub) },
  }, pub);
  if (!p.body?.id) throw new Error(`Publish: ${JSON.stringify(p.body)}`);
  return p.body.id;
}

// ── main ──
const posted = loadPosted();
const postedIds = new Set(posted.map((p) => p.id));
const reels = fs.readdirSync(OUT_DIR).filter((f) => f.endsWith(".json"))
  .map((f) => JSON.parse(fs.readFileSync(path.join(OUT_DIR, f), "utf8")))
  .filter((c) => !postedIds.has(c.id) && fs.existsSync(c.out))
  .sort((a, b) => (a.rendered < b.rendered ? 1 : -1)); // newest first

if (!reels.length) { console.log("No unposted reels."); process.exit(0); }
const next = reels[0];
const caption = `${next.headline}\n\nWatch via ${next.channel}.\n\n${HASHTAGS}`;

console.log(`Next reel: ${next.id} — "${next.headline}" (via ${next.channel})`);
console.log(`Caption:\n${caption}\n`);

if (!LIVE || !GO) {
  console.log(`[DRY] LIVE=${LIVE}, --go=${GO}. Not posting. Set LIVE=true in .env and pass --go to publish.`);
  process.exit(0);
}

// rate limit
const last = posted[0];
if (last?.posted_at && Date.now() - Date.parse(last.posted_at) < RATE_LIMIT_MS) {
  console.log(`Rate-limited: last post ${Math.round((Date.now() - Date.parse(last.posted_at)) / 60000)}m ago.`);
  process.exit(0);
}

const token = env.IG_SACH_TOKEN, igId = env.IG_SACH_ID;
if (!token || !igId) { console.log("Missing IG_SACH_TOKEN / IG_SACH_ID."); process.exit(1); }

try {
  console.log("Uploading to Catbox...");
  const url = await uploadCatbox(next.out, "video/mp4");
  console.log(`URL: ${url}\nPublishing reel...`);
  const pid = await igReel(igId, token, url, caption);
  posted.unshift({ id: next.id, headline: next.headline, ig_id: pid, posted_at: new Date().toISOString() });
  savePosted(posted);
  console.log(`✓ Posted reel: ${pid}`);
} catch (e) {
  console.log(`✗ Post failed: ${e.message}`);
  process.exit(1);
}
