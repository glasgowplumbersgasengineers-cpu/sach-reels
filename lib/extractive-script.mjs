// No-AI reel script: built only from sentences the outlets themselves published, each
// credited to its outlet. Runs with zero API quota, so reels never stop when free AI
// limits are used up. Nothing is paraphrased, so nothing can be invented.

const PLACES = [
  "Islamabad", "Rawalpindi", "Lahore", "Karachi", "Peshawar", "Quetta", "Multan", "Faisalabad", "Hyderabad", "Gwadar",
  "Sialkot", "Gujranwala", "Bahawalpur", "Sukkur", "Larkana", "Abbottabad", "Mardan", "Swat", "Bannu", "Dera Ismail Khan",
  "Kohat", "Khyber", "Bajaur", "North Waziristan", "South Waziristan", "Kurram", "Chitral", "Gilgit", "Skardu", "Muzaffarabad",
  "Turbat", "Chagai", "Reko Diq", "Panjgur", "Khuzdar", "Zhob", "Kalat", "Mastung", "Sibi", "Thar", "Tharparkar", "Mirpurkhas",
  "Nawabshah", "Jhang", "Sargodha", "Sahiwal", "Okara", "Kasur", "Chaman", "Torkham", "Wagah", "Hub", "Lasbela", "Awaran",
  "Balochistan", "Sindh", "Punjab", "Khyber Pakhtunkhwa", "Gilgit-Baltistan", "Azad Kashmir",
];
const PLACE_RE = new RegExp(`\\b(${PLACES.sort((a, b) => b.length - a.length).map((p) => p.replace(/[-]/g, "[- ]")).join("|")})\\b`, "i");

const JUNK = /cookie|subscribe|newsletter|all rights reserved|©|follow us|download|whatsapp|read more|also read|click here|sign up|advertisement|photo:|file photo|image:|reuters\/|afp\/|getty|\bupdated\b|\bpublished\b|^\W|https?:|@/i;
const DANGLING = /^(?:he|she|it|they|this|that|these|those|his|her|their|its|however|but|and|meanwhile|moreover|furthermore|also|meanwhile|separately|earlier|later|in addition|on the other hand)\b/i;
const STOP = new Set("about after again against also among another around because been before being between both could during each from have having into more most must only other over said says same should since some such than that their them then there these they this those through under until very were what when where which while will with would your report reports reported according officials official people pakistan".split(" "));

const norm = (t) => String(t || "").toLowerCase().replace(/[“”"‘’'`]/g, "").replace(/[^\p{L}\p{N}% ]/gu, " ").replace(/\s+/g, " ").trim();
const words = (t) => new Set(norm(t).split(" ").filter((w) => w.length > 3 && !STOP.has(w)).map((w) => w.replace(/s$/, "")));
function overlap(a, b) {
  const A = words(a), B = words(b);
  if (!A.size || !B.size) return 0;
  return [...A].filter((w) => B.has(w)).length / Math.min(A.size, B.size);
}

function sentences(text) {
  return String(text || "")
    .replace(/\s+/g, " ")
    .replace(/([.!?]["”’]?)\s+(?=["“‘]?[A-Z])/g, "$1\n")
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);
}

// Sentence fit to be spoken on its own: complete, not too long, not boilerplate.
function usable(s) {
  const n = s.split(/\s+/).length;
  if (n < 7 || n > 26 || s.length > 175) return false;
  if (!/[.!?]["”’]?$/.test(s) || /(?:\.\.\.|…)["”’]?$/.test(s) || JUNK.test(s) || DANGLING.test(s)) return false;
  if ((s.match(/["“”]/g) || []).length % 2 === 1) return false; // quote opened but not closed
  // Commentary and editorial voice, unless it is someone's attributed statement.
  if (/\b(?:represents?|grave|must|should|ought|needs? to|it is time|unacceptable|shameful|clearly|undoubtedly|deplorable|we believe)\b/i.test(s) && !/\b(?:said|says|told|according to|stated|added)\b/i.test(s)) return false;
  if (/\b(?:you|your|we|our|us)\b/i.test(s.replace(/["“][^"”]*["”]/g, ""))) return false;
  return true;
}

const FUNC = new Set("a an the of in on at to for from by with and or but were was are is be been has have had who which that following after before during since while as per than into over under across".split(" "));
const NUM = /\b\d[\d,.]*(?:\s?(?:%|percent|per cent|million|billion|crore|lakh|bn|mn))?/i;

function visualFor(s, used) {
  // A quoted statement with a named speaker.
  const q = s.match(/["“]([^"”]{12,160})["”]/);
  const who = s.match(/\b(?:said|says|told|according to)\s+((?:[A-Z][\w.-]+\s?){1,4})/) || s.match(/((?:[A-Z][\w.-]+\s){1,4})(?:said|says|told)\b/);
  if (q && who && !used.has("quote:" + q[1])) { used.add("quote:" + q[1]); return { type: "quote", who: who[1].trim(), role: "", text: q[1].trim() }; }
  // A number that is not a year or a date.
  const n = s.match(NUM);
  if (n && !/^(?:19|20)\d\d$/.test(n[0]) && !/\b(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d|\d+\s+(?:January|February|March|April|May|June|July|August|September|October|November|December)/i.test(s.slice(Math.max(0, n.index - 12), n.index + n[0].length + 12))) {
    const value = n[0].replace(/\s?(?:percent|per cent)$/i, "%").replace(/[.,]$/, "");
    if (!used.has("stat:" + value)) {
      used.add("stat:" + value);
      const label = [];
      for (const w of s.slice(n.index + n[0].length).replace(/^[\s,]+/, "").split(/\s+/)) {
        const c = w.replace(/[^\w-]/g, "");
        if (!c || FUNC.has(c.toLowerCase()) || label.length >= 2) break;
        label.push(c);
        if (/[,.;:]$/.test(w)) break;
      }
      return { type: "stat", value, label: label.join(" ").toUpperCase() };
    }
  }
  // A Pakistani place, mapped once.
  const p = s.match(PLACE_RE);
  if (p && !used.has("map:" + p[1].toLowerCase())) {
    used.add("map:" + p[1].toLowerCase());
    return { type: "map", place: p[1], country: "Pakistan", zoom: /balochistan|sindh|punjab|khyber pakhtunkhwa|gilgit-baltistan|azad kashmir/i.test(p[1]) ? "country" : "region", label: p[1].toUpperCase() };
  }
  // Otherwise stamp the most specific name in the sentence.
  const names = [...s.matchAll(/\b([A-Z][a-z]+(?:[\s-][A-Z][a-z]+){0,3})\b/g)]
    .map((m) => m[1].replace(/^(?:The|A|An|In|On|At|After|Before|During|While|Pakistan)\s+/, ""))
    .filter((w) => w.length > 3 && !/^(?:The|Pakistan|Government|Police|Officials?|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)$/.test(w));
  const pick = names.sort((a, b) => b.length - a.length).find((w) => !used.has("stamp:" + w));
  if (pick) { used.add("stamp:" + pick); return { type: "stamp", text: pick.toUpperCase(), sub: "", phrase: pick }; }
  return { type: "stamp", text: s.split(/\s+/).slice(-2).join(" ").replace(/[^\w\s-]/g, "").toUpperCase(), sub: "" };
}

function highlightFor(s, v) {
  if (v.type === "stat") return [s.match(NUM)?.[0].replace(/[.,]$/, "")].filter(Boolean);
  if (v.type === "map") return [s.match(PLACE_RE)?.[1]].filter(Boolean);
  if (v.type === "stamp" && v.phrase) return [v.phrase];
  const p = s.match(PLACE_RE);
  return p ? [p[1]] : [];
}

export function extractiveScript(story, coverages, outletDir, outlets, hasPhoto) {
  const name = (id) => outletDir[id]?.name || id.charAt(0).toUpperCase() + id.slice(1);
  const titleWords = words(story.title);

  // Every usable sentence, with where it came from and how many other outlets back it up.
  const pool = [];
  const seenOutlet = new Set();
  const byNewest = [...coverages].sort((a, b) => Date.parse(b.published_at || 0) - Date.parse(a.published_at || 0));
  for (const c of byNewest) {
    if (seenOutlet.has(c.source_id)) continue;
    const text = (c.full_content || c.summary || "").slice(0, 3000);
    const ss = sentences(text);
    if (!ss.length) continue;
    seenOutlet.add(c.source_id);
    ss.slice(0, 12).forEach((s, pos) => { if (usable(s)) pool.push({ s, outlet: name(c.source_id), id: c.source_id, pos }); });
  }
  for (const a of pool) {
    a.support = new Set(pool.filter((b) => b.id !== a.id && overlap(a.s, b.s) > 0.45).map((b) => b.id)).size;
    const rel = [...words(a.s)].filter((w) => titleWords.has(w)).length;
    a.score = a.support * 3 + Math.min(rel, 4) * 1.5 + Math.max(0, 6 - a.pos) + (NUM.test(a.s) ? 2 : 0) + (/["“]/.test(a.s) ? 1.5 : 0) + (/\b(?:said|says|according to|told)\b/.test(a.s) ? 1 : 0) - Math.max(0, a.s.split(/\s+/).length - 18) * 0.4;
  }
  if (pool.length < 5) throw new Error(`only ${pool.length} usable sentences in the reporting`);

  // Best sentences, no two saying the same thing, nothing that just repeats the headline.
  const picked = [];
  for (const a of [...pool].sort((x, y) => y.score - x.score)) {
    if (overlap(a.s, story.title) > 0.7) continue;
    if (picked.some((p) => overlap(p.s, a.s) > 0.4)) continue;
    // Keep the reel near a minute: at most 5 facts, about 85 spoken words (numbers read long).
    if (picked.reduce((n, p) => n + p.s.split(/\s+/).length, 0) + a.s.split(/\s+/).length > 85) continue;
    picked.push(a);
    if (picked.length >= 5) break;
  }
  if (picked.length < 3) throw new Error(`only ${picked.length} distinct facts in the reporting`);
  // Tell it in the order reporters do: lead facts first.
  picked.sort((a, b) => a.pos - b.pos || b.score - a.score);

  const used = new Set();
  const title = String(story.title).replace(/\s+/g, " ").trim().replace(/[.!?]*$/, ".");
  const hookVisual = hasPhoto ? { type: "photo", label: (story.topic || "News").toUpperCase() } : visualFor(title, used);
  const scenes = [{ say: title, highlight: highlightFor(title, hookVisual), source: `HEADLINE · ${outlets.length} OUTLETS`, visual: hookVisual }];
  for (const a of picked) {
    const v = visualFor(a.s, used);
    scenes.push({ say: a.s, highlight: highlightFor(a.s, v), source: `PER ${a.outlet.toUpperCase()}${a.support ? ` · +${a.support} MORE` : ""}`, visual: v });
  }

  const spoken = (d) => d === "First" ? "first to report" : d.replace(/^\+(\d+)m$/, "$1 minutes later").replace(/^\+(\d+)h$/, (_, h) => `${h} hour${h === "1" ? "" : "s"} later`);
  if (outlets.length >= 2) {
    const followers = outlets.slice(1, 3).filter((o) => o.delayLabel).map((o) => `${o.name} ${spoken(o.delayLabel)}`);
    const line = `${outlets[0].name} reported it first.${followers.length ? ` ${followers.join(", ")}.` : ""}${outlets.length > 3 ? ` ${outlets.length} outlets in all.` : ""}`;
    scenes.push({ say: line, highlight: ["first"], source: "SACHHH COVERAGE TRACKER", visual: { type: "outlets" } });
  }
  scenes.push({ say: "Send this to someone who only sees one side of the news.", highlight: ["one side"], source: "", visual: { type: "end" } });
  return { scenes, captionHook: title, model: "extractive (no AI)" };
}
