// No-AI reel script: built only from sentences the outlets themselves published, each
// credited to its outlet. Runs with zero API quota, so reels never stop when free AI
// limits are used up. Nothing is paraphrased, so nothing can be invented.

const PK_PLACES = [
  "Islamabad", "Rawalpindi", "Lahore", "Karachi", "Peshawar", "Quetta", "Multan", "Faisalabad", "Hyderabad", "Gwadar",
  "Sialkot", "Gujranwala", "Bahawalpur", "Sukkur", "Larkana", "Abbottabad", "Mardan", "Swat", "Bannu", "Dera Ismail Khan",
  "Kohat", "Khyber", "Bajaur", "North Waziristan", "South Waziristan", "Kurram", "Chitral", "Gilgit", "Skardu", "Muzaffarabad",
  "Turbat", "Chagai", "Reko Diq", "Panjgur", "Khuzdar", "Zhob", "Kalat", "Mastung", "Sibi", "Thar", "Tharparkar", "Mirpurkhas",
  "Nawabshah", "Jhang", "Sargodha", "Sahiwal", "Okara", "Kasur", "Chaman", "Torkham", "Wagah", "Hub", "Lasbela", "Awaran",
  "Balochistan", "Sindh", "Punjab", "Khyber Pakhtunkhwa", "Gilgit-Baltistan", "Azad Kashmir",
];
// World places mapped to exact Natural Earth country names + zoom so international stories get real glowing maps.
const WORLD_PLACES = {
  "iran": { place: "Tehran", country: "Iran", zoom: "region", label: "IRAN" },
  "tehran": { place: "Tehran", country: "Iran", zoom: "region", label: "TEHRAN · IRAN" },
  "united nations": { place: "New York", country: "United States of America", zoom: "world", label: "UNITED NATIONS · NY" },
  "new york": { place: "New York", country: "United States of America", zoom: "region", label: "NEW YORK" },
  "washington": { place: "Washington, D.C.", country: "United States of America", zoom: "region", label: "WASHINGTON DC" },
  "united states": { place: "Washington, D.C.", country: "United States of America", zoom: "world", label: "UNITED STATES" },
  "israel": { place: "Tel Aviv", country: "Israel", zoom: "region", label: "ISRAEL" },
  "gaza": { place: "Gaza", country: "Palestine", zoom: "region", label: "GAZA" },
  "palestine": { place: "Gaza", country: "Palestine", zoom: "region", label: "PALESTINE" },
  "middle east": { place: "Riyadh", country: "Saudi Arabia", zoom: "world", label: "MIDDLE EAST" },
  "saudi arabia": { place: "Riyadh", country: "Saudi Arabia", zoom: "region", label: "SAUDI ARABIA" },
  "riyadh": { place: "Riyadh", country: "Saudi Arabia", zoom: "region", label: "RIYADH" },
  "uae": { place: "Abu Dhabi", country: "United Arab Emirates", zoom: "region", label: "UAE" },
  "dubai": { place: "Dubai", country: "United Arab Emirates", zoom: "region", label: "DUBAI · UAE" },
  "qatar": { place: "Doha", country: "Qatar", zoom: "region", label: "QATAR" },
  "doha": { place: "Doha", country: "Qatar", zoom: "region", label: "DOHA · QATAR" },
  "china": { place: "Beijing", country: "China", zoom: "region", label: "CHINA" },
  "beijing": { place: "Beijing", country: "China", zoom: "region", label: "BEIJING · CHINA" },
  "india": { place: "New Delhi", country: "India", zoom: "region", label: "INDIA" },
  "new delhi": { place: "New Delhi", country: "India", zoom: "region", label: "NEW DELHI" },
  "afghanistan": { place: "Kabul", country: "Afghanistan", zoom: "region", label: "AFGHANISTAN" },
  "kabul": { place: "Kabul", country: "Afghanistan", zoom: "region", label: "KABUL" },
  "russia": { place: "Moscow", country: "Russia", zoom: "world", label: "RUSSIA" },
  "moscow": { place: "Moscow", country: "Russia", zoom: "region", label: "MOSCOW" },
  "ukraine": { place: "Kyiv", country: "Ukraine", zoom: "region", label: "UKRAINE" },
  "turkey": { place: "Ankara", country: "Turkey", zoom: "region", label: "TURKEY" },
  "turkiye": { place: "Ankara", country: "Turkey", zoom: "region", label: "TURKIYE" },
  "london": { place: "London", country: "United Kingdom", zoom: "region", label: "LONDON · UK" },
  "geneva": { place: "Geneva", country: "Switzerland", zoom: "region", label: "GENEVA" },
  "vienna": { place: "Vienna", country: "Austria", zoom: "region", label: "VIENNA · IAEA" },
};
const ALL_PLACES = [...PK_PLACES, ...Object.keys(WORLD_PLACES)];
const PLACE_RE = new RegExp(`\\b(${ALL_PLACES.sort((a, b) => b.length - a.length).map((p) => p.replace(/[-]/g, "[- ]")).join("|")})\\b`, "i");

// Boilerplate from RSS feeds and article pages, never spoken.
const JUNK = /cookie|subscribe|newsletter|all rights reserved|©|follow us|download|whatsapp|read more|also read|click here|sign up|advertisement|photo:|file photo|image:|reuters\/|afp\/|getty|\bupdated\b|\bpublished\b|appeared first on|the post |\[…\]|\[\.\.\.\]|\[&#8230;\]|^\W|https?:|@|\bcontinue reading\b/i;
const DANGLING = /^(?:he|she|it|they|this|that|these|those|his|her|their|its|however|but|and|meanwhile|moreover|furthermore|also|separately|earlier|later|in addition|on the other hand|the decision|the move|the step|the increase|the development|the statement|the official account)\b|^the (?:division|ministry|embassy|department|committee|body|spokesperson|official|source|agency|company|firm|court|bench|panel|board|report|sources?)\b(?! of [A-Z])/i;
// ("The division said..." makes no sense without saying which division.)
const STOP = new Set("about after again against also among another around because been before being between both could during each from have having into more most must only other over said says same should since some such than that their them then there these they this those through under until very were what when where which while will with would your report reports reported according officials official people pakistan country across announced approved".split(" "));

const norm = (t) => String(t || "").toLowerCase().replace(/[“”"‘’'`]/g, "").replace(/[^\p{L}\p{N}% ]/gu, " ").replace(/\s+/g, " ").trim();
const words = (t) => new Set(norm(t).split(" ").filter((w) => w.length > 3 && !STOP.has(w)).map((w) => w.replace(/s$/, "")));
function overlap(a, b) {
  const A = words(a), B = words(b);
  if (!A.size || !B.size) return 0;
  return [...A].filter((w) => B.has(w)).length / Math.min(A.size, B.size);
}
// Content words a sentence adds beyond what has already been said.
const fresh = (s, said) => [...words(s)].filter((w) => !said.has(w)).length;

function sentences(text) {
  return String(text || "")
    .replace(/\s+/g, " ")
    // never split inside amounts like "Rs. 1.19" or abbreviations like "Rs." / "No."
    .replace(/([.!?]["”’]?)\s+(?=["“‘]?[A-Z])/g, (m, p, off, str) => (/(?:\bRs|\bNo|\bMr|\bDr|\bSt|\bvs)\.$/i.test(str.slice(Math.max(0, off - 3), off + 1)) || /\b[A-Z]\.$/.test(str.slice(Math.max(0, off - 2), off + 1)) ? m : `${p}\n`))
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);
}

// Sentence fit to be spoken on its own: complete, short, not boilerplate, not opinion.
function usable(s) {
  const n = s.split(/\s+/).length;
  if (n < 7 || n > 24 || s.length > 165) return false;
  if (!/^["“‘]?[A-Z0-9]/.test(s)) return false; // a fragment, not a sentence
  if (!/[.!?]["”’]?$/.test(s) || /(?:\.\.\.|…)["”’]?$/.test(s) || JUNK.test(s) || DANGLING.test(s)) return false;
  if (/(?:\bRs\.?|PKR|\$)\s?\d+\.$/i.test(s)) return false; // cut off mid-amount ("an increase of Rs1.")
  if ((s.match(/["“”]/g) || []).length % 2 === 1) return false; // quote opened but not closed
  if (/\b(?:represents?|grave|must|should|ought|needs? to|it is time|unacceptable|shameful|clearly|undoubtedly|deplorable|we believe|expected to)\b/i.test(s) && !/\b(?:said|says|told|according to|stated|added)\b/i.test(s)) return false;
  if (/\b(?:you|your|we|our|us)\b/i.test(s.replace(/["“][^"”]*["”]/g, ""))) return false;
  return true;
}

const FUNC = new Set("a an the of in on at to for from by with and or but were was are is be been has have had who which that following after before during since while as than into over under across".split(" "));
// Whole amounts only: "Rs1.19", "Rs20.8 billion", "8,000", "12%". Never the tail of a decimal.
const NUM = /(?<![\w.,])(?:(?:Rs\.?|PKR|\$)\s?)?\d[\d,]*(?:\.\d+)?(?:\s?(?:%|percent|per cent|million|billion|trillion|crore|lakh|bn|mn))?/i;
const GENERIC = /^(?:The|Pakistan|Government|Police|Officials?|Country|Electric|National|Federal|Provincial|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|January|February|March|April|May|June|July|August|September|October|November|December)$/i;

function visualFor(s, used) {
  // A quoted statement with a named speaker.
  const q = s.match(/["“]([^"”]{12,160})["”]/);
  const who = s.match(/\b(?:said|says|told|according to)\s+((?:[A-Z][\w.-]+\s?){1,4})/) || s.match(/((?:[A-Z][\w.-]+\s){1,4})(?:said|says|told)\b/);
  if (q && who && !used.has("quote:" + q[1])) { used.add("quote:" + q[1]); return { type: "quote", who: who[1].trim(), role: "", text: q[1].trim() }; }
  // An amount that is not a year or a date.
  const n = s.match(NUM);
  // A number that is part of a name ("M-10", "278th", "24K") is not an amount.
  const inName = n && (/[A-Za-z]-?$/.test(s.slice(0, n.index)) && !/(?:Rs|PKR)$/.test(s.slice(0, n.index)) || /^(?:st|nd|rd|th|K)\b/.test(s.slice(n.index + n[0].length)));
  if (n && !inName && !/^(?:19|20)\d\d$/.test(n[0]) && !/\b(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d|\d+\s+(?:January|February|March|April|May|June|July|August|September|October|November|December)/i.test(s.slice(Math.max(0, n.index - 12), n.index + n[0].length + 12))) {
    const value = n[0].replace(/\s?(?:percent|per cent)$/i, "%").replace(/[.,]$/, "");
    if (!used.has("stat:" + value)) {
      used.add("stat:" + value);
      const label = [];
      for (const w of s.slice(n.index + n[0].length).replace(/^[\s,]+/, "").split(/\s+/)) {
        const c = w.replace(/[^\w-]/g, "");
        if (!c || (FUNC.has(c.toLowerCase()) && !(label.length === 0 && c.toLowerCase() === "per")) || label.length >= 3) break;
        label.push(c);
        if (/[,.;:]$/.test(w)) break;
      }
      return { type: "stat", value, label: label.join(" ").toUpperCase() };
    }
  }
  // A Pakistani or world place, mapped up to twice per reel (with curved arc from Pakistan on international stories).
  const p = s.match(PLACE_RE);
  if (p) {
    const key = p[1].toLowerCase();
    const mapCount = [...used].filter((x) => x.startsWith("map:")).length;
    if (!used.has("map:" + key) && mapCount < 2) {
      used.add("map:" + key);
      const w = WORLD_PLACES[key];
      if (w) {
        const mentionsPk = /\bpakistan/i.test(s);
        return {
          type: "map",
          place: w.place,
          country: w.country,
          zoom: mentionsPk ? "world" : w.zoom,
          label: w.label,
          ...(mentionsPk && w.country !== "Pakistan" ? { to: { place: "Islamabad", country: "Pakistan" } } : {}),
        };
      }
      return {
        type: "map",
        place: p[1],
        country: "Pakistan",
        zoom: /balochistan|sindh|punjab|khyber pakhtunkhwa|gilgit-baltistan|azad kashmir/i.test(p[1]) ? "country" : "region",
        label: p[1].toUpperCase(),
      };
    }
  }
  // A real name (two or more capitalised words, or an acronym), once per reel.
  const names = [...s.matchAll(/\b([A-Z][a-z]+(?:[\s-](?:[A-Z][a-z]+|of|al)){1,5}|[A-Z]{3,6})\b/g)]
    .map((m) => m[1].replace(/^(?:The|A|An|In|On|At|After|Before|During|While|Pakistan's|Pakistan)\s+/, "").replace(/\s+(?:of|al)$/, ""))
    .filter((w) => w.length > 2 && !GENERIC.test(w) && !w.split(/\s+/).every((x) => GENERIC.test(x))
      && !w.split(/[\s-]+/).some((x) => /^(?:January|February|March|April|May|June|July|August|September|October|November|December)$/.test(x)));
  const pick = names.sort((a, b) => b.length - a.length).find((w) => !used.has("stamp:" + w.toLowerCase()));
  if (pick) { used.add("stamp:" + pick.toLowerCase()); return { type: "stamp", text: pick.toUpperCase(), sub: "", phrase: pick }; }
  // Nothing worth a card: let the photos carry it.
  return { type: "photo", label: "" };
}

function highlightFor(s, v) {
  if (v.type === "stat") return [s.match(NUM)?.[0].replace(/[.,]$/, "")].filter(Boolean);
  if (v.type === "map") return [s.match(PLACE_RE)?.[1]].filter(Boolean);
  if (v.type === "stamp" && v.phrase) return [v.phrase];
  const p = s.match(PLACE_RE) || s.match(NUM);
  return p ? [(p[1] || p[0]).replace(/[.,]$/, "")] : [];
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
    a.score = a.support * 2 + Math.min(rel, 3) * 1.2 + Math.max(0, 5 - a.pos) + (NUM.test(a.s) ? 2 : 0) + (/["“]/.test(a.s) ? 2 : 0) + (/\b(?:said|says|according to|told)\b/.test(a.s) ? 1 : 0) - Math.max(0, a.s.split(/\s+/).length - 16) * 0.5;
  }
  if (pool.length < 4) throw new Error(`only ${pool.length} usable sentences in the reporting`);

  // Each fact must add something new: no line that restates the headline or an earlier line.
  const said = new Set(words(story.title));
  const picked = [];
  for (const a of [...pool].sort((x, y) => y.score - x.score)) {
    if (overlap(a.s, story.title) >= 0.4) continue;
    if (picked.some((p) => overlap(p.s, a.s) > 0.3)) continue;
    if (fresh(a.s, said) < 3) continue;
    // About 25-30 seconds: 3 facts, ~48 spoken words (people watch about 5 seconds on average).
    if (picked.reduce((n, p) => n + p.s.split(/\s+/).length, 0) + a.s.split(/\s+/).length > 48) continue;
    picked.push(a);
    for (const w of words(a.s)) said.add(w);
    if (picked.length >= 3) break;
  }
  if (picked.length < 2) throw new Error(`only ${picked.length} distinct facts in the reporting`);
  picked.sort((a, b) => a.pos - b.pos || b.score - a.score);

  const used = new Set();
  const title = String(story.title).replace(/\s+/g, " ").trim().replace(/[.!?]*$/, ".");
  const hookVisual = visualFor(title, used);
  const scenes = [{ say: title, highlight: highlightFor(title, hookVisual), source: `${outlets.length} OUTLETS REPORTING`, visual: hookVisual }];
  for (const a of picked) {
    const v = visualFor(a.s, used);
    scenes.push({ say: a.s, highlight: highlightFor(a.s, v), source: `PER ${a.outlet.toUpperCase()}${a.support ? ` · +${a.support} MORE` : ""}`, visual: v });
  }
  // Always include the Ground News-style Bias & Coverage Breakdown scene when 2+ outlets covered it.
  if (outlets.length >= 2) {
    const counts = {};
    for (const o of outlets) {
      const k = o.leaning && o.leaning !== "unknown" ? o.leaning : "independent";
      counts[k] = (counts[k] || 0) + 1;
    }
    const labels = {
      government: "pro-government",
      establishment: "pro-establishment",
      independent: "independent",
      opposition: "pro-opposition",
      "anti-establishment": "critical",
      partisan: "partisan",
    };
    const breakdown = Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([k, n]) => `${n} ${labels[k] || k}`)
      .join(", ");
    const first = outlets[0]?.name ? ` ${outlets[0].name} broke it first.` : "";
    scenes.push({
      say: `${outlets.length} outlets covered this: ${breakdown}.${first}`,
      highlight: [`${outlets.length}`, "outlets", "first"],
      source: "SACHHH BIAS & COVERAGE TRACKER",
      visual: { type: "outlets" },
    });
  }
  scenes.push({ say: "Send this to someone who only reads one side of the news.", highlight: ["one", "side"], source: "", visual: { type: "end" } });
  return { scenes, captionHook: title, model: "extractive (no AI)" };
}
