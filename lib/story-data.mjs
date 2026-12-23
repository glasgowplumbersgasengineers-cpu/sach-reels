// Live SACH data for reels: pick a story, build the outlet timeline, fetch a news photo.
import fs from "fs";
import path from "path";

export const SUPABASE = "https://ravxdhdlvsnmcywhoczb.supabase.co";
export const PUBLISHABLE = "sb_publishable_8n_AsELzjF9yWiBk216O7w_fet8fmev";
const SACH_DATA = "D:/SACH/src/data";

const JUNK = /\b(?:price in pakistan|specifications?|exchange rates?|currency rates?|gold (?:price|rate)s?|weather|forecast|cricket|psl|match)\b|\bdollar at rs/i;

export async function rest(pathAndQuery) {
  const res = await fetch(`${SUPABASE}/rest/v1/${pathAndQuery}`, { headers: { apikey: PUBLISHABLE, Authorization: `Bearer ${PUBLISHABLE}` } });
  if (!res.ok) throw new Error(`REST ${res.status}: ${await res.text()}`);
  return res.json();
}

export function loadOutletDirectory(root) {
  const dir = {};
  // Local: read the live scraper list. Cloud (GitHub Actions): a copy of its id/name pairs.
  const scraperPath = fs.existsSync("D:/SACH/supabase/functions/scrape-news/index.ts")
    ? "D:/SACH/supabase/functions/scrape-news/index.ts"
    : path.join(root, "assets", "data", "scraper-sources.txt");
  if (fs.existsSync(scraperPath)) {
    for (const m of fs.readFileSync(scraperPath, "utf8").matchAll(/\{ id: "([^"]+)", name: "([^"]+)"/g)) dir[m[1]] = { name: m[2], leaning: "unknown" };
  }
  const dataDir = fs.existsSync(SACH_DATA) ? SACH_DATA : path.join(root, "assets", "data");
  for (const f of ["sources.ts", "international-sources.ts"]) {
    const p = path.join(dataDir, f);
    if (!fs.existsSync(p)) continue;
    for (const m of fs.readFileSync(p, "utf8").matchAll(/id:\s*"([^"]+)",\s*name:\s*"([^"]+)"[\s\S]*?bias:\s*"([^"]+)"/g)) dir[m[1]] = { name: m[2], leaning: m[3] };
  }
  return dir;
}

const COV_FIELDS = "story_id,source_id,published_at,url,headline,summary,full_content";

// Real view counts (Dec 2026, 98 posts): ceremonial headlines had a median of 8 views,
// everything else 13, and stories that touch people's lives averaged about double.
// Small sample, so this only nudges the order; it never blocks a story.
const CEREMONIAL = /\b(?:visits?|meets?|calls? on|felicitat\w*|congratulat\w*|tribute|condol\w*|reaffirms?|inaugurat\w*|stresses|urges?|vows?|calls? for|lauds?|hails?|backs|discuss(?:es)?|cooperation|bilateral|envoy|summit|pledges?|reiterates?|underscores?)\b/i;
const IMPACT = /\b(?:kill\w*|dead|dies|deaths?|attacks?|arrest\w*|blasts?|crash\w*|floods?|snowfall|earthquake|outage|bans?|banned|prices?|bills?|petrol|diesel|tax\w*|electricity|gas|fuel|inflation|salar\w*|jobs?|fees?|sold|sell|take over|rupee|closure|suspend\w*|fraud|scam|leak\w*|hikes?)\b/i;
export const interest = (title) => (IMPACT.test(title) ? 12 : 0) - (CEREMONIAL.test(title) ? 12 : 0);

// Biggest story first: many outlets + high importance + live PK trends + IG topic performance.
export async function pickStory(postedFile, storyId, exclude = new Set(), { trends = [], topTopics = [] } = {}) {
  if (storyId) {
    const [story] = await rest(`stories?select=*&id=eq.${storyId}`);
    if (!story) return null;
    return { story, coverages: await rest(`coverages?select=${COV_FIELDS}&story_id=eq.${storyId}`) };
  }
  const since = new Date(Date.now() - 18 * 3600 * 1000).toISOString();
  // published_at is the very first article. Big stories need hours to reach 3 outlets, so counting
  // 18 hours from it hid the best ones: count from when SACHHH had the story, first article at most 30 hours old.
  const oldest = new Date(Date.now() - 30 * 3600 * 1000).toISOString();
  const stories = await rest(`stories?select=id,title,topic,slug,published_at,editorial_score,importance_score,editorial_flag,image_url,ai_summary,key_points&created_at=gte.${since}&published_at=gte.${oldest}&editorial_score=gte.7&order=importance_score.desc,editorial_score.desc&limit=40`);
  const reeled = new Set([...await rest("reel_posts?select=story_id"), ...await rest("social_posts?select=story_id")].map((r) => r.story_id)); // a swipe post counts too
  try { JSON.parse(fs.readFileSync(postedFile, "utf8")).forEach((p) => reeled.add(p.story_id)); } catch { /* none yet */ }
  // Skip follow-ups of a story that already got a reel in the last 36 hours (e.g. a third Reko Diq angle).
  const since36 = new Date(Date.now() - 36 * 3600 * 1000).toISOString();
  const recent = [...await rest(`reel_posts?select=story_id&posted_at=gte.${since36}`), ...await rest(`social_posts?select=story_id&posted_at=gte.${since36}`)];
  const recentTitles = recent.length ? (await rest(`stories?select=title&id=in.(${recent.map((r) => r.story_id).filter(Boolean).join(",")})`)).map((r) => r.title) : [];
  const key = (t) => new Set(String(t).toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter((w) => w.length > 3 && !/^(?:pakistan|says|after|over|with|from|amid|into|against)$/.test(w)));
  const sameAsRecent = (t) => { const A = key(t); return recentTitles.some((r) => { const B = key(r); const n = [...A].filter((w) => B.has(w)).length; return n >= 2; }); };
  const candidates = stories.filter((s) => !s.editorial_flag && !reeled.has(s.id) && !exclude.has(s.id) && !JUNK.test(s.title) && s.topic !== "Sports" && !sameAsRecent(s.title));
  if (!candidates.length) return null;
  const covs = await rest(`coverages?select=story_id,source_id&story_id=in.(${candidates.map((s) => s.id).join(",")})`);
  const outletsOf = {};
  for (const c of covs) (outletsOf[c.story_id] ??= new Set()).add(c.source_id);
  const trendTerms = trends.flatMap((t) => String(t).toLowerCase().split(/\s+/).filter((w) => w.length > 3 && !/^(?:pakistan|pakistani|today|live|news|match|price|with|from|score|result|latest|update|time|date|india|world)$/.test(w)));
  const topicBoost = new Map(topTopics.filter((t) => t.posts >= 8 && t.avgViews > 0).slice(0, 3).map((t, idx) => [String(t.topic || "").toLowerCase(), (3 - idx) * 4]));
  const ageH = (s) => (Date.now() - Date.parse(s.published_at)) / 3600000;
  const trendMatch = (s) => {
    const text = `${s.title} ${s.ai_summary || ""}`.toLowerCase();
    const has = new Set(text.split(/[^a-z0-9]+/));
    return trendTerms.some((w) => has.has(w)) ? 14 : 0;
  };
  // What changes ordinary people's money, bills, papers or safety comes first. Attacks and
  // accusations rank lower: those need a person's check before they are published.
  const affects = (t) => (/\b(?:petrol|diesel|fuel|gas|electricity|load-?shedding|tariff|bills?|prices?|inflation|flour|sugar|ghee|tax(?:es)?|salar(?:y|ies)|pensions?|wages?|jobs?|visas?|passports?|cnic|nadra|bisp|loans?|schools?|exams?|holidays?|hospitals?|medicines?|polio|dengue|smog|fog|floods?|rain|heatwave|earthquake|traffic|motorway|flights?|trains?|internet|sim|whatsapp|subsid(?:y|ies)|deadline|ban(?:s|ned)?)\b/i.test(t) ? 22 : 0)
    - (/\b(?:terroris[mt]s?|militants?|attack(?:s|ed)?|killed|corps commanders|blasphemy|rape|murder|treason|fitna)\b/i.test(t) ? 25 : 0);
  const score = (s) =>
    Math.min(outletsOf[s.id]?.size || 0, 10) * 6 +
    (s.importance_score || 0) * 5 +
    s.editorial_score +
    trendMatch(s) +
    interest(s.title) +
    affects(s.title) +
    (topicBoost.get(String(s.topic || "").toLowerCase()) || 0) -
    ageH(s) * 1.5;
  // Thin single-source stories give the script writer too little to work with.
  const solid = candidates.filter((s) => (outletsOf[s.id]?.size || 0) >= 3);
  if (!solid.length) return null;
  solid.sort((a, b) => score(b) - score(a));
  // An explainer needs real reporting to explain; skip stories that are a headline repeated.
  for (const story of solid.slice(0, 5)) {
    const coverages = await enrich(await rest(`coverages?select=${COV_FIELDS}&story_id=eq.${story.id}`));
    const text = new Set(coverages.map((c) => (c.full_content || c.summary || "").slice(0, 1500)));
    const chars = [...text].reduce((n, t) => n + t.length, 0) + (story.ai_summary || "").length;
    if (chars >= 2200) return { story, coverages };
    console.log(`Skipping thin story (${chars} chars of reporting): ${story.title}`);
  }
  return null;
}

// RSS often gives one line per article. Read the article pages themselves (paragraph text only)
// for the outlets whose stored text is short.
const JUNK_P = /cookie|subscribe|newsletter|all rights reserved|©|follow us|download (?:the )?app|whatsapp channel|read more|also read/i;
async function articleText(url) {
  try {
    const html = await (await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(9000) })).text();
    const paras = [...html.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)]
      .map((m) => m[1].replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&#8217;|&rsquo;/g, "'").replace(/&#8220;|&#8221;|&ldquo;|&rdquo;|&quot;/g, '"').replace(/\s+/g, " ").trim())
      .filter((p) => p.length > 70 && !JUNK_P.test(p));
    return paras.join(" ").slice(0, 2500);
  } catch { return ""; }
}

export async function enrich(coverages) {
  const short = coverages.filter((c) => (c.full_content || "").length < 800 && c.url && !/news\.google\.com|bing\.com\/news/.test(c.url)).slice(0, 6);
  const texts = await Promise.all(short.map((c) => articleText(c.url)));
  short.forEach((c, i) => { if (texts[i].length > (c.full_content || "").length) c.full_content = texts[i]; });
  return coverages;
}

function delayLabel(ms) {
  if (ms <= 0) return "First";
  const m = Math.round(ms / 60000);
  if (m > 72 * 60) return null; // ignore bogus stale RSS dates
  return m < 60 ? `+${m}m` : `+${Math.round(m / 60)}h`;
}

export function buildOutlets(coverages, outletDir) {
  const first = new Map();
  for (const c of coverages) {
    const t = c.published_at ? Date.parse(c.published_at) : Infinity;
    if (!first.has(c.source_id) || t < first.get(c.source_id).t) first.set(c.source_id, { t, headline: c.headline });
  }
  const ordered = [...first.entries()].sort((a, b) => a[1].t - b[1].t);
  const t0 = ordered[0]?.[1].t ?? Date.now();
  return ordered.map(([id, { t, headline }]) => {
    const info = outletDir[id] || { name: id.charAt(0).toUpperCase() + id.slice(1), leaning: "unknown" };
    return { name: info.name, leaning: info.leaning, headline: headline || null, delayLabel: ordered.length > 1 && Number.isFinite(t) ? delayLabel(t - t0) : null };
  });
}

const BAD_PHOTO_RE = /(?:googleusercontent\.com|news\.google\.com|gstatic\.com|favicon|logo|placeholder|default[-_]image|brand[-_]banner|share[-_]card|og[-_]default|wp-content\/themes)/i;

export async function fetchPhoto(story, coverages, outPath) {
  const candidates = [];
  if (story.image_url && !BAD_PHOTO_RE.test(story.image_url)) candidates.push(story.image_url);
  for (const c of coverages.slice(0, 6)) {
    if (!c.url || /news\.google\.com|bing\.com\/news/.test(c.url)) continue;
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
      const res = await fetch(`https://wsrv.nl/?url=${encodeURIComponent(inner)}&w=1080&h=1350&fit=cover&output=jpg&q=88`, { signal: AbortSignal.timeout(15000) });
      const buf = Buffer.from(await res.arrayBuffer());
      if (res.ok && (res.headers.get("content-type") || "").startsWith("image/") && buf.length > 65_000) {
        fs.writeFileSync(outPath, buf);
        return true;
      }
    } catch { /* next */ }
  }
  return false;
}
