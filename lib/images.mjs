// Many images per reel, all free: every outlet's own article photos, plus freely licensed
// photos (Wikimedia Commons, Openverse) of the people, places and bodies in the story.
// Each is cropped to 1080x1920 through wsrv.nl and saved as img_NN.jpg in the render folder.
import fs from "fs";
import path from "path";
import crypto from "crypto";

const UA = "SachhhReels/1.0 (+https://www.sachhh.com)";
const BAD = /(?:googleusercontent\.com|news\.google\.com|gstatic\.com|favicon|logo|placeholder|default[-_]?image|brand[-_]banner|share[-_]card|og[-_]default|wp-content\/themes|avatar|gravatar|icon|sprite|banner|advert|\/ads?\/|doubleclick|pixel|blank|spacer|loader|lazy|emoji|flag-|whatsapp|facebook\.com|twitter\.com|youtube|\.svg|\.gif)/i;
const TOPIC_QUERY = {
  // Scenery only: generic photos of people (soldiers, crowds) could show the wrong country or event.
  Economy: ["Karachi skyline"], Politics: ["Parliament House Islamabad"], World: ["Islamabad Faisal Mosque"],
  Security: ["Balochistan landscape"], Climate: ["Indus river Pakistan"],
};

async function get(url, ms = 9000, json = false) {
  const r = await fetch(url, { headers: { "User-Agent": json ? UA : "Mozilla/5.0" }, signal: AbortSignal.timeout(ms) });
  if (!r.ok) throw new Error(String(r.status));
  return json ? r.json() : r.text();
}

// Article photos: og/twitter image plus large inline images inside the story body.
async function articleImages(url, keys = []) {
  try {
    const html = await get(url);
    const out = [];
    for (const m of html.matchAll(/<meta[^>]+(?:property|name)=["'](?:og:image|twitter:image)(?::src)?["'][^>]*>/gi)) {
      const c = m[0].match(/content=["']([^"']+)["']/i);
      if (c) out.push(c[1]);
    }
    // Inline photos only from inside the story itself, never sidebars or related-story strips.
    const body = html.match(/<article[\s\S]*?<\/article>/i)?.[0] || "";
    for (const m of body.matchAll(/<img\b[^>]*>/gi)) {
      const tag = m[0];
      const set = tag.match(/(?:data-)?srcset=["']([^"']+)["']/i)?.[1];
      const best = set ? set.split(",").map((s) => s.trim().split(/\s+/)).sort((a, b) => parseInt(b[1] || "0") - parseInt(a[1] || "0"))[0]?.[0] : null;
      const src = best || tag.match(/(?:data-src|data-lazy-src|src)=["']([^"']+)["']/i)?.[1];
      const w = Number(tag.match(/width=["']?(\d+)/i)?.[1] || 0);
      // Inline photos must be about this story: alt text or file name shares a headline word.
      const about = `${tag.match(/alt=["']([^"']*)["']/i)?.[1] || ""} ${src || ""}`.toLowerCase();
      if (src && (!w || w >= 400) && /\.(?:jpe?g|png|webp)|wp-content\/uploads|\/images?\//i.test(src) && keys.some((k) => about.includes(k))) out.push(src);
    }
    return [...new Set(out.map((u) => { try { return new URL(u.replace(/&amp;/g, "&"), url).href; } catch { return null; } }).filter((u) => u && u.startsWith("http") && !BAD.test(u)))].slice(0, 4);
  } catch { return []; }
}

async function commons(q, n = 4) {
  try {
    const u = `https://commons.wikimedia.org/w/api.php?action=query&format=json&generator=search&gsrnamespace=6&gsrlimit=${n * 2}&gsrsearch=${encodeURIComponent(`${q} filetype:bitmap`)}&prop=imageinfo&iiprop=url|extmetadata|size&iiurlwidth=1280`;
    const d = await get(u, 9000, true);
    return Object.values(d.query?.pages || {})
      .filter((p) => q.toLowerCase().split(/\s+/).filter((w) => w.length > 3).every((k) => String(p.title || "").toLowerCase().includes(k)))
      .map((p) => p.imageinfo?.[0])
      .filter((i) => i && i.width >= 800 && /\.(?:jpe?g|png)$/i.test(i.url))
      .slice(0, n)
      .map((i) => ({ url: i.thumburl || i.url, credit: `${(i.extmetadata?.Artist?.value || "Wikimedia Commons").replace(/<[^>]+>/g, "").trim().slice(0, 40)} (${i.extmetadata?.LicenseShortName?.value || "CC"})` }));
  } catch { return []; }
}

async function openverse(q, n = 3) {
  try {
    const d = await get(`https://api.openverse.org/v1/images/?q=${encodeURIComponent(q)}&license_type=commercial&page_size=${n}`, 9000, true);
    // Keep only photos actually about the query (their title or tags name it).
    const keys = q.toLowerCase().split(/\s+/).filter((w) => w.length > 3 && w !== "pakistan");
    return (d.results || []).filter((r) => {
      const t = `${r.title || ""} ${(r.tags || []).map((x) => x.name).join(" ")}`.toLowerCase();
      return keys.every((k) => t.includes(k));
    }).map((r) => ({ url: r.url, credit: `${String(r.creator || "Openverse").slice(0, 40)} (${String(r.license || "cc").toUpperCase()})` }));
  } catch { return []; }
}

// Names worth searching for: multi-word proper names and acronyms from the title and the script.
export function entities(title, scenes = []) {
  const text = [title, ...scenes.map((s) => s.say)].join(". ");
  const found = new Map();
  // Multi-word names only: single words and acronyms ("NEPRA") bring back unrelated photos.
  for (const m of text.matchAll(/\b([A-Z][a-z]+(?:[\s-](?:[A-Z][a-z]+|of|al)){1,4})\b/g)) {
    const e = m[1].replace(/^(?:The|In|On|At|After|President|Prime Minister|PM|Chief Minister|CM|Minister)\s+/, "").trim();
    if (e.length < 3 || !/\s/.test(e) || /January|February|March|April|May|June|July|August|September|October|November|December|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday/.test(e) || /^(?:The|This|That|Pakistan|Pakistani|Saturday|Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|SACHHH|SACH|PER|AFP|APP)$/i.test(e)) continue;
    found.set(e, (found.get(e) || 0) + 1);
  }
  return [...found.entries()].sort((a, b) => b[1] - a[1]).map(([e]) => e).slice(0, 5);
}

async function save(url, file) {
  try {
    const r = await fetch(`https://wsrv.nl/?url=${encodeURIComponent(url)}&w=1080&h=1920&fit=cover&a=attention&output=jpg&q=82`, { signal: AbortSignal.timeout(15000) });
    const buf = Buffer.from(await r.arrayBuffer());
    if (!r.ok || !(r.headers.get("content-type") || "").startsWith("image/") || buf.length < 45_000) return null;
    fs.writeFileSync(file, buf);
    return crypto.createHash("md5").update(buf).digest("hex");
  } catch { return null; }
}

export async function collectImages(story, coverages, scenes, dir, max = 30) {
  const news = [];
  const urls = [...new Set(coverages.map((c) => c.url).filter((u) => u && !/news\.google\.com|bing\.com\/news/.test(u)))].slice(0, 12);
  if (story.image_url && !BAD.test(story.image_url)) news.push({ url: story.image_url, credit: null });
  const keys = String(story.title).toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter((w) => w.length > 3 && !/^(?:pakistan|says|after|over|with|from|across|country|announces?)$/.test(w));
  for (const list of await Promise.all(urls.map((u) => articleImages(u, keys)))) for (const u of list) news.push({ url: u, credit: null });

  const names = entities(story.title, scenes);
  const free = [];
  // Openverse indexes Commons and Flickr CC photos; Commons directly is the backup.
  for (const list of await Promise.all(names.map((n) => openverse(n, 5)))) free.push(...list);
  if (free.length < 8) for (const list of await Promise.all(names.slice(0, 3).map((n) => commons(n, 4)))) free.push(...list);
  for (const q of TOPIC_QUERY[story.topic] || ["Pakistan city street"]) free.push(...await openverse(q, 8));

  // News photos first (most on-topic), then interleave the free ones.
  // Same photo in different sizes ("-1024x576", "?w=800") counts once.
  const keyOf = (u) => u.replace(/[?#].*$/, "").replace(/-\d{2,4}x\d{2,4}(?=\.\w+$)/, "").replace(/\/(?:w|h|s)\d{2,4}\//g, "/").toLowerCase().split("/").pop();
  const dedup = (list) => { const k = new Set(); return list.filter((c) => { const x = keyOf(c.url); if (k.has(x)) return false; k.add(x); return true; }); };
  news.splice(0, news.length, ...dedup(news));
  free.splice(0, free.length, ...dedup(free));
  const queue = [...news.slice(0, 6)];
  const restNews = news.slice(6);
  while (restNews.length || free.length) { if (free.length) queue.push(free.shift()); if (restNews.length) queue.push(restNews.shift()); }
  const seen = new Set();
  const out = [];
  const credits = new Set();
  for (let i = 0; i < queue.length && out.length < max; i += 6) {
    const batch = queue.slice(i, i + 6);
    const got = await Promise.all(batch.map((c, k) => save(c.url, path.join(dir, `img_tmp_${i + k}.jpg`))));
    batch.forEach((c, k) => {
      const tmp = path.join(dir, `img_tmp_${i + k}.jpg`);
      if (!got[k] || seen.has(got[k]) || out.length >= max) { fs.rmSync(tmp, { force: true }); return; }
      seen.add(got[k]);
      const name = `img_${String(out.length).padStart(2, "0")}.jpg`;
      fs.renameSync(tmp, path.join(dir, name));
      out.push(name);
      if (c.credit) credits.add(c.credit);
    });
  }
  return { images: out, credits: [...credits], news: Math.min(news.length, out.length) };
}
