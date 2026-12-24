// Turns a SACH story + its coverages into a scene-by-scene explainer script.
// Every scene = one short spoken sentence + one visual (map, stat, quote, claim...).
// Facts are checked against the source material before anything reaches the video.
import { loadEnv } from "../config.mjs";
import { SUPABASE } from "./story-data.mjs";
import { overlap as repeats, HOME_ADDRESS } from "./reel-qa.mjs";

const env = loadEnv();

const VISUALS = `Visual types. The angle-bracket values are placeholders: fill every field from THIS story's MATERIAL, and make the visual show exactly what its own "say" sentence says. Vary types; never the same type twice in a row.
- {"type":"map","place":"<town or site>","lat":<number>,"lon":<number>,"country":"<country>","zoom":"country|region|world","label":"<2-3 WORDS>","to":{"place":"<second place>","country":"<its country>","lat":<number>,"lon":<number>}}  "to" is optional and draws an arrow between two places. Use real coordinates.
- {"type":"stat","value":"<number from MATERIAL>","label":"<WHAT IT COUNTS>","source":"<WHO SAYS SO>"}
- {"type":"stamp","text":"<1-3 WORDS>","sub":"<max 6 words>"}  a single word or phrase stamped on screen, for a sentence with no number or place.
- {"type":"quote","who":"<speaker>","role":"<their title>","text":"<words copied exactly from MATERIAL, max 25 words>"}
- {"type":"claim","who":"<who is making the claim>","text":"<the claim, max 12 words>","status":"CLAIMED|NOT VERIFIED|CONFIRMED|DENIED|OFFICIAL"}
- {"type":"list","title":"<2-4 words>","items":["<max 4 short items>"]}
- {"type":"photo","label":"<what the photo shows>"}  the story's news photo; at most once.
- {"type":"outlets"}  who reported it and how fast; exactly once.
- {"type":"end"}  last scene only.`;

function prompt(story, material, timeline, learnings = "") {
  return `You write high-retention short vertical-video news scripts for SACH (sachhh.com), Pakistan's Ground News — neutral, factual, zero opinions, structured with a Viral Story Loop (open-loop hook -> concrete escalation -> media bias payoff -> loop back).

${learnings ? `PAST PERFORMANCE & TREND SIGNALS (use this to shape sharper hooks):\n${learnings}\n` : ""}STRICT RULES
1. Use ONLY facts in MATERIAL. Do not add anything you know from elsewhere.
2. When a named person says, asks or orders something, keep exactly their meaning: add nothing, join nothing. Attribute claims: "Pakistan says", "the group claims", "Dawn reports". Never state an allegation, accusation or blame as fact. No loaded adjectives.
3. "scenes": 6 to 7 scenes AFTER the hook, including "outlets" and "end". The whole reel must run about 25 seconds, so keep only the facts a viewer would repeat to a friend. Each "say" is ONE short punchy spoken sentence, max 12 words, numbers in digits ("39%", "$200 million"), crisp rhythm with zero filler words ("consequently", "specifically", "meanwhile").
4. "hooks": 3 different pattern-interrupt OPEN-LOOP hooks (max 9 words each). Most viewers leave within 5 seconds, so the first 3 words must carry the sharpest concrete fact: the number, the place, or what changes for ordinary people. Lead with the effect on people, not the official who announced it ("Petrol stays at Rs301", not "Government announces petrol price decision"). Never open with a flat newspaper headline or "Breaking". The video opens with one of them, so no line in "scenes" may say the hook's fact again in other words, and the second scene must answer what the hook raised.
5. Story-loop flow: Open-loop hook -> what just happened -> where (map with curved arc if 2 places) -> who says what (claims/quotes) -> the key number (stat) -> why it matters -> how Pakistan's outlets split (outlets) -> share-trigger loop end.
6. Exactly one "outlets" scene, about two-thirds through. Its "say" is natural speech from the OUTLET TIMELINE, e.g. "Express Tribune broke it first. Geo followed 25 minutes later."
7. Last scene type "end": "say" asks one short question about the viewer's own life that they can answer in a comment, e.g. "Is your gas on during the day? Tell us your city." Never ask them to blame a person, party, group or country, and never ask about deaths or attacks: for those stories use "Follow for every side of Pakistan's news." Max 14 words.
   Disputes between countries or parties (India, Kashmir, Afghanistan, PTI and government): EVERY line that states a position must name who holds it ("Pakistan says Kashmir is disputed territory"), even if the articles state it as plain fact.
8. "highlight": 1 or 2 words (a name, thing or number, never a verb or a filler like "subsequent") copied exactly from that scene's "say" to box in SACH Green on screen.
9. "source": short uppercase attribution naming the outlets or officials the facts come from, e.g. "PER ISPR · DAWN" or "CLAIM · NOT INDEPENDENTLY VERIFIED". Never "SACH SUMMARY".
10. Never give a house, street or plot number of where anyone lives; the sector or city is enough. Use quotation marks only for words a report itself puts in quotation marks. For a court case say what the court decided, why the dispute started and what the losing side says. Use "map" once or twice, and use one in the first two scenes: it is the look viewers know. Use "stamp" at most once, "photo" never. In a "claim", "who" is the person or body MAKING the claim, never its target.
11. Every "say" states a concrete fact. No filler like "Key facts below" or "What we know".
12. When a sentence's main point is a number, use a "stat" visual for it. Use digits (950, 8), not words.
13. If sources disagree on a number, say so ("reports range from 5 to 8") rather than picking one.
14. Official labels such as "Fitna al-Hindustan", "Fitna al-Khawarij" or "India-backed" are the government's terms: write "what officials call Fitna al-Hindustan", never use them as a group's own name.
15. Never write a scene about which outlet reported or covered the story; the "outlets" scene does that. If MATERIAL is thin, write fewer scenes rather than padding.

${VISUALS}

STORY TITLE: ${story.title}
TOPIC: ${story.topic || "Pakistan"}

OUTLET TIMELINE (for the outlets scene):
${timeline}

MATERIAL:
${material}

Reply with JSON only: {"cover_word":"1-2 ALL-CAPS WORDS FOR GIANT MAGAZINE COVER (max 14 chars, e.g. HOSTAGES, NO DEAL, HIKE?)","cover_stamp":"2-3 ALL-CAPS WORDS FOR TILTED STAMP PILL (max 18 chars, e.g. $6B MINE, 7 DAYS, Rs2.88 HIKE)","cover_sub":"one crisp 5-8 word subtitle for the cover","hooks":[{"say":"...","highlight":["..."],"source":"...","visual":{...}}],"scenes":[{"say":"...","highlight":["..."],"source":"...","visual":{...}}],"caption_hook":"one-line Instagram caption opener, max 15 words"}`;
}

// Free AI providers, tried in order. Each Groq model has its own daily token limit, and
// SACH's news pipeline shares the same Groq key, so one model is often used up by the
// time a reel runs. GitHub Models works inside GitHub Actions through the workflow's own
// token (permissions: models: read), with separate daily limits per model.
const PROVIDERS = [
  { name: "sach", model: "gemini" }, // SACH's own Gemini quota, through the reel-ai function
  { name: "groq", model: "openai/gpt-oss-120b" },
  { name: "github", model: "openai/gpt-4.1" },
  { name: "groq", model: "qwen/qwen3.8-27b" },
  { name: "github", model: "openai/gpt-4o" },
  { name: "groq", model: "openai/gpt-oss-20b" },
  { name: "groq", model: "openai/gpt-oss-safeguard-20b" },
  { name: "github", model: "openai/gpt-4.1-mini" },
];
const exhausted = new Set(); // providers out of daily quota (or unusable) for the rest of this run
const label = (p) => `${p.name} ${p.model}`;

function available() {
  const groqKey = env.GROQ_API_KEY || process.env.GROQ_API_KEY;
  const ghKey = process.env.GITHUB_MODELS_TOKEN || process.env.GITHUB_TOKEN;
  return PROVIDERS.filter((p) => !exhausted.has(label(p)) && (p.name === "sach" ? process.env.SACH_ADMIN_SECRET : p.name === "groq" ? groqKey : ghKey));
}

// Ask the first provider that still has quota; on a daily limit or a broken provider,
// move to the next one. Per-minute limits wait briefly first.
export async function llm(text, temperature = 0.4, opts = {}) {
  let lastErr = new Error("no AI provider available (set GROQ_API_KEY or GITHUB_TOKEN)");
  for (const p of available().filter((x) => !opts.only || x.name === opts.only)) {
    for (let i = 0; i < 3; i++) {
      try {
        const out = await callOnce(p, typeof text === "function" ? text(p) : text, temperature, opts);
        return { out, model: label(p) };
      } catch (e) {
        lastErr = e;
        const msg = String(e.message);
        const perMinute = / 429:/.test(msg) && !/per day|TPD|RPD|daily|UserByDay/i.test(msg) && i < 2;
        // Broken JSON is a one-off slip, not a used-up limit: ask the same provider again.
        if (opts.only && /JSON|Unexpected/i.test(msg) && i < 2) { await wait(3000); continue; }
        if (perMinute) {
          const s = Math.min((Number(e.retryAfter) || 30) + 2, 70);
          console.log(`  ${label(p)} busy, waiting ${s}s`);
          await wait(s * 1000);
          continue;
        }
        // Daily limit, auth/model errors: this provider is done for this run.
        if (/ (?:429|401|403|404|413):/.test(msg)) exhausted.add(label(p));
        console.log(`  ${label(p)} unavailable: ${msg.slice(0, 140)}`);
        break;
      }
    }
  }
  throw lastErr;
}

async function callOnce(p, text, temperature, opts = {}) {
  if (p.name === "sach") {
    const ask = () => fetch(`${SUPABASE}/functions/v1/reel-ai`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-sach-admin": process.env.SACH_ADMIN_SECRET },
      body: JSON.stringify({ prompt: text, temperature, max_tokens: 5000, quality: temperature === 0 || opts.only ? "fast" : "best" }),
      signal: AbortSignal.timeout(130000),
    });
    let res = await ask();
    // Usually a per-minute limit: worth one short wait before the smaller backups.
    if (res.status === 429) { await wait(35000); res = await ask(); }
    const raw = await res.text();
    if (!res.ok) throw new Error(`${label(p)} ${res.status}: ${raw.slice(0, 200)} (per day)`);
    return JSON.parse(JSON.parse(raw).text.replace(/^```(?:json)?\s*|\s*```$/g, "").trim());
  }
  const groq = p.name === "groq";
  const url = groq ? "https://api.groq.com/openai/v1/chat/completions" : "https://models.github.ai/inference/chat/completions";
  const key = groq ? (env.GROQ_API_KEY || process.env.GROQ_API_KEY) : (process.env.GITHUB_MODELS_TOKEN || process.env.GITHUB_TOKEN);
  const body = {
    model: p.model,
    messages: [{ role: "user", content: text }],
    temperature,
    response_format: { type: "json_object" },
  };
  const maxTokens = p.model.includes("safeguard")
    ? (temperature === 0 ? 1100 : 1900)
    : (temperature === 0 ? 2200 : 3500);
  if (groq) {
    body.max_completion_tokens = maxTokens;
    if (p.model.startsWith("openai/gpt-oss")) body.reasoning_effort = opts.long || p.model.includes("safeguard") ? "low" : "medium";
    // A swipe post is a longer answer: thinking less leaves room for it inside the free limit.
    if (opts.long && !p.model.includes("safeguard")) body.max_completion_tokens = 4200;
  } else {
    body.max_tokens = maxTokens;
  }
  const res = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(120000),
  });
  const raw = await res.text();
  if (!res.ok) {
    const err = new Error(`${label(p)} ${res.status}: ${raw.slice(0, 300)}`);
    err.retryAfter = res.headers.get("retry-after") || (raw.match(/try again in (\d+(?:\.\d+)?)s/) || [])[1];
    throw err;
  }
  let d;
  // A non-JSON reply (seen from GitHub Models outside Actions) means the provider isn't usable here.
  try { d = JSON.parse(raw); } catch { throw new Error(`${label(p)} 404: non-JSON reply "${raw.slice(0, 40)}"`); }
  const content = String(d.choices?.[0]?.message?.content || "").replace(/^```(?:json)?\s*|\s*```$/g, "").replace(/<think>[\s\S]*?<\/think>/g, "").trim();
  return JSON.parse(content);
}

const norm = (t) => String(t || "").toLowerCase().replace(/[“”"‘’'`]/g, "").replace(/[^\p{L}\p{N}%.,$ ]/gu, " ").replace(/\s+/g, " ").trim();
const digits = (t) => String(t || "").replace(/[^\d.]/g, "");

function inPakistan(lat, lon) { return lat > 23 && lat < 37.5 && lon > 60.5 && lon < 77.8; }

const NUM_WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, hundred: 100 };
const STOP = new Set("about after again against also among another around because been before being between both could during each from have having into more most must only other over said says same should since some such than that their them then there these they this those through under until very were what when where which while will with would your report reports reported according officials official people".split(" "));

// Share of a sentence's content words that appear in the source articles.
function grounding(say, mat) {
  const words = norm(say).split(" ").filter((w) => w.length > 3 && !STOP.has(w) && !NUM_WORDS[w]);
  if (!words.length) return 1;
  return words.filter((w) => mat.includes(w.replace(/s$/, ""))).length / words.length;
}

// Share of content words two sentences have in common (catches the same fact said twice).
function overlap(a, b) {
  const words = (t) => new Set(norm(t).split(" ").filter((w) => w.length > 3 && !STOP.has(w)).map((w) => w.replace(/s$/, "")));
  const A = words(a), B = words(b);
  if (!A.size || !B.size) return 0;
  return [...A].filter((w) => B.has(w)).length / Math.min(A.size, B.size);
}

// Drop or downgrade anything that is not supported by the material.
const WEAK_STAMP = /^(?:january|february|march|april|may|june|july|august|september|october|november|december|subsequent|also|latest|recent|further|several|various|new|major|important|following|previous|current|officially|rejects?|says?|reiterates?|vows?|calls?|condemns?|announces?|warns?|\w{3,}ed)$/i;
// Words inside quotation marks must be in a report exactly as written.
export const badQuote = (text, mat) => [...String(text || "").matchAll(/[“"]([^”"]{12,})[”"]/g)].some((m) => !mat.includes(norm(m[1])));

export function validate(raw, material, outletLine, hasPhoto, bare = false) {
  const mat = norm(material);
  const matDigits = new Set((material.match(/\d[\d,.]*/g) || []).map((n) => n.replace(/,/g, "").replace(/\.$/, "")));
  for (const [w, n] of Object.entries(NUM_WORDS)) if (new RegExp(`\\b${w}\\b`).test(mat)) matDigits.add(String(n));
  const scenes = [];
  let usedOutlets = false, usedPhoto = false;
  for (const s of raw.scenes || []) {
    if (!s || typeof s.say !== "string" || s.say.trim().split(/\s+/).length < 5) continue;
    let say = s.say.trim().replace(/\s+/g, " ");
    if (!/[.!?]["”’]?$/.test(say)) say += ".";
    // "Just signed" for a visit three weeks ago is false. Keep "just" only if a report uses it.
    say = say.replace(/\bjust ([a-z]+(?:ed|en|t|ut|de|ok|on|ew|an|un)\b)/gi, (m, verb) => material.toLowerCase().includes(`just ${verb.toLowerCase()}`) ? m : verb);
    // "India's illegal actions" is one side's verdict; "India's actions" is the fact.
    say = say.replace(/(['’]s) (?:illegal|unlawful) (?=(?:actions?|measures?|moves?|steps?)\b)/gi, "$1 ");
    const everything = [say, s.visual?.text, s.visual?.sub, s.visual?.value, s.visual?.label, s.visual?.place, s.visual?.to?.place, s.visual?.to?.label, ...(s.visual?.items || [])].filter(Boolean).join(" . ");
    if (HOME_ADDRESS.test(everything)) { console.log("  dropped (a home address)"); continue; }
    if (badQuote(say, mat)) { console.log(`  dropped (quotation marks around words no report has): ${say}`); continue; }
    // A number spoken or shown must exist in the source articles, written either way.
    const shown = [say, s.visual?.text, s.visual?.sub, s.visual?.value, ...(s.visual?.items || [])].join(" ");
    const nums = (shown.match(/\d[\d,.]*/g) || []).map((n) => n.replace(/,/g, "").replace(/\.$/, ""));
    for (const w of norm(shown).split(" ")) if (NUM_WORDS[w]) nums.push(String(NUM_WORDS[w]));
    // The closing line is ours ("one side of the news"), not a fact from the articles.
    if (s.visual?.type !== "end" && nums.some((n) => !matDigits.has(n))) { console.log(`  dropped (number not in sources): ${say}`); continue; }
    if (s.visual?.type !== "outlets" && s.visual?.type !== "end" && grounding(say, mat) < 0.55) { console.log(`  dropped (not in sources): ${say}`); continue; }
    // One side's legal position is not SACHHH's fact.
    if (/internationally recogni[sz]ed|\billegal(?:ly)? (?:actions?|occup\w*|measures?|annex\w*)/i.test(say) && !ATTRIBUTED.test(say)) { console.log(`  dropped (a position with nobody named): ${say}`); continue; }
    if (s.visual?.type === "end" && scenes.some((x) => x.visual.type === "end")) continue;
    if (/^(?:key (?:points|facts)|what we know|in summary|to sum up|here are)\b/i.test(say)) { console.log(`  dropped (filler): ${say}`); continue; }
    if (s.visual?.type !== "outlets" && /\b(?:also |first )?(?:reported|covered|carried)\b(?: the| this| it| on)/i.test(say) && !/\b(?:says?|said|claims?)\b/i.test(say)) { console.log(`  dropped (who-reported line; the outlets scene covers it): ${say}`); continue; }
    if (scenes.some((x) => overlap(x.say, say) > 0.5)) { console.log(`  dropped (repeats an earlier line): ${say}`); continue; }
    let v = s.visual && typeof s.visual === "object" ? { ...s.visual } : { type: "stamp", text: "" };
    if (v.type === "quote" && !(v.text && mat.includes(norm(v.text)))) {
      v = { type: "claim", who: v.who || "", text: v.text || say, status: "CLAIMED" };
    }
    if (v.type === "stat") {
      const d = digits(v.value).replace(/\.$/, "");
      if (!d || ![...matDigits].some((m) => m.replace(/\.$/, "") === d)) v = { type: "stamp", text: (v.label || "").split("·")[0].trim().slice(0, 24), sub: "" };
    }
    if (v.type === "map") {
      const lat = Number(v.lat), lon = Number(v.lon);
      const pk = /pakistan/i.test(v.country || "") || /pakistan/i.test(v.place || "");
      if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 85 || Math.abs(lon) > 180 || (pk && !inPakistan(lat, lon))) {
        v = { type: "stamp", text: String(v.place || "").toUpperCase().slice(0, 24), sub: v.label || "" };
      } else if (v.to && !(v.to.place && say.toLowerCase().includes(String(v.to.place).toLowerCase()))) delete v.to;
    }
    if (v.type === "photo") { if (!hasPhoto || usedPhoto) v = { type: "stamp", text: v.label?.split("·")[0]?.trim() || "", sub: "" }; usedPhoto = true; }
    if (v.type === "outlets") { if (usedOutlets) continue; usedOutlets = true; }
    if (v.type === "stamp") {
      const words = norm(v.text).split(" ").filter((w) => w.length > 3);
      if (!v.text || words.some((w) => !mat.includes(w))) v = { type: "stamp", text: (Array.isArray(s.highlight) && s.highlight[0]) || say.split(" ").slice(-2).join(" "), sub: "" };
      // A sub that is a stray fragment ("R") or the rest of a split name ("FITNA" + "AL-HINDUSTAN") is not a caption.
      const sub = String(v.sub || "").trim();
      if (sub.length < 3) v.sub = "";
      else if (new RegExp(`${norm(v.text)}[ -]${norm(sub)}`).test(norm(say).replace(/-/g, " ").replace(/ +/g, " ")) || norm(say).includes(`${norm(v.text)} ${norm(sub).replace(/-/g, " ")}`)) { v.text = `${v.text} ${sub}`; v.sub = ""; }
      // A label officials use for a group is their wording, not SACHHH's: show it as an attributed claim.
      const lab = say.match(/^(.{3,60}?)\s+(?:refers?|referred|calls?|called|labels?|labelled|labeled|terms?|termed|describes?|described)\b/i);
      if (lab) v = { type: "claim", who: lab[1].replace(/^(?:the)\s+/i, ""), text: say.replace(/\.$/, ""), status: "OFFICIAL" };
      // "one of the largest" is not a statistic, so "one" never becomes a number card.
      const n = say.match(/(?:(?<=\bRs\.?\s?)|(?<=\$)|\b)\d[\d,.]*\b/i)?.[0] ?? String(norm(say).split(" ").map((w) => (w === "one" ? 0 : NUM_WORDS[w])).find(Boolean) ?? "");
      const label = norm(v.text) === norm(n) || NUM_WORDS[norm(v.text)] ? (v.sub || "") : v.text;
      if (n) v = { type: "stat", value: n.replace(/\.$/, ""), label: String(label || "").toUpperCase(), source: String(s.source || "").toUpperCase().replace(/\bSACH(?:HH)? SUMMARY\b/g, "MULTIPLE OUTLETS") };
    }
    // A stamp must be words the viewer hears in this same sentence.
    if (v.type === "stamp" && !norm(say).includes(norm(v.text))) {
      const h = (Array.isArray(s.highlight) ? s.highlight : []).find((x) => x && norm(say).includes(norm(x)));
      v = { type: "stamp", text: h || say.replace(/[.!?"”’]+$/, "").split(" ").slice(-2).join(" "), sub: "" };
    }
    // One empty word ("SUBSEQUENT", "OCCURRED") says nothing in giant letters: use a name from the line.
    if (v.type === "stamp" && WEAK_STAMP.test(String(v.text).trim())) {
      const name = say.slice(say.indexOf(" ") + 1).match(/\b[A-Z][\w-]+(?:\s+[A-Z][\w-]+){0,2}/g)?.find((x) => !/^(?:January|February|March|April|May|June|July|August|September|October|November|December)\b/.test(x)) || say.match(/^(?:The\s+|An?\s+)?((?!The\b|An?\b)[A-Z][\w-]+(?:\s+[A-Z][\w-]+)?)/)?.[1];
      const noun = say.replace(/[^A-Za-z\s-]/g, " ").split(/\s+/).filter((x) => x.length > 4 && !WEAK_STAMP.test(x)).sort((a, b) => b.length - a.length)[0];
      v = { type: "stamp", text: name || noun || v.text, sub: "" };
    }
    // A year is a date, not a quantity: "2050" must not count up to "2,050".
    if (v.type === "stat" && /^(?:19|20)\d\d$/.test(digits(v.value)) && !/[%$₨]|rs|bn|million|billion|crore|lakh/i.test(`${v.value} ${v.label}`)) {
      const yr = digits(v.value);
      v = !say.includes(yr) ? { type: "stamp", text: say.match(/\b(?!The\b|An?\b)[A-Z][\w-]+(?:\s+(?:and\s+)?[A-Z][\w-]+)*/)?.[0].slice(0, 24) || say.split(" ").slice(0, 2).join(" "), sub: "" } : { type: "stamp", text: yr, sub: String(v.label || "").replace(/^\s*(?:19|20)\d\d\s*/, "").slice(0, 40) };
    }
    // "December 20" is a date, not a count: show the subject of the sentence instead of a big "20".
    if (v.type === "stat") {
      const MON = "(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*";
      const d = digits(v.value).replace(/\D/g, "");
      if (d && Number(d) <= 31 && new RegExp(`\\b${MON}\\.?\\s+${d}\\b|\\b${d}(?:st|nd|rd|th)?\\s+${MON}\\b`, "i").test(say)) {
        const plain = (x) => typeof x === "string" && x.length > 3 && !WEAK_STAMP.test(x.trim()) && !/\d/.test(x) && !new RegExp(`^${MON}$`, "i").test(x.trim()) && norm(say).includes(norm(x));
        const pick = (Array.isArray(s.highlight) ? s.highlight : []).find(plain)
          || say.replace(/[^A-Za-z\s-]/g, " ").split(/\s+/).filter(plain).sort((a, b) => b.length - a.length)[0];
        v = { type: "stamp", text: pick || say.split(" ").slice(0, 2).join(" "), sub: "" };
      }
    }
    // Show the whole amount as spoken: "Rs80 billion", not "80".
    if (v.type === "stat" && !/[a-z%$]/i.test(String(v.value))) {
      const whole = [...say.matchAll(/(?:\bR[se]\.?\s?|\bPKR\s?|\$\s?)?\d[\d,]*(?:\.\d+)?(?:\s?(?:%|percent|per cent|million|billion|trillion|crore|lakh)(?![a-z]))?/gi)].map((m) => m[0]).find((x) => digits(x.replace(/Rs\./i, "Rs")) === digits(v.value));
      if (whole) {
        v.value = whole.replace(/\s?(?:percent|per cent)$/i, "%").trim();
        v.label = String(v.label || "").replace(/^\s*(?:rs\.?|pkr|percent|per cent|million|billion|trillion|crore|lakh)\b\s*/i, "");
      }
    }
    if (v.type === "stat") {
      v.label = String(v.label || "").replace(new RegExp(`^\\s*${String(v.value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*`), "").toUpperCase();
      // Keep "more than 950" honest on the card as "950+".
      const q = say.match(/\b(more than|over|at least|nearly|about|around|up to)\s+([\d,.]+)/i);
      if (q && digits(q[2]) === digits(v.value)) v.approx = q[1].toLowerCase();
    }
    if (v.type === "stat" && scenes.some((x) => x.visual.type === "stat" && digits(x.visual.value) === digits(v.value))) {
      console.log(`  dropped (repeats a number already shown): ${say}`);
      continue;
    }
    const line = v.type === "outlets" ? outletLine : say;
    const highlight = v.type === "outlets" ? ["first"] : (Array.isArray(s.highlight) ? s.highlight : []).filter((h) => typeof h === "string" && say.toLowerCase().includes(h.toLowerCase()));
    scenes.push({ say: line, highlight, source: v.type === "outlets" ? "SACHHH COVERAGE TRACKER" : String(s.source || "").toUpperCase().replace(/^(?:PHOTO|MAP|STAT|STAMP|LIST|QUOTE|CLAIM|END|OUTLETS)\s*·\s*/, "").replace(/^SACH$/, "").replace(/bSACH(?:HH)? SUMMARYb/g, "MULTIPLE OUTLETS").slice(0, 60), visual: v });
  }
  // Every reel shows the satellite map at least once.
  if (!bare && !scenes.some((x) => x.visual.type === "map")) {
    const s = scenes.find((x) => x.visual.type === "stamp" && /pakistan/i.test(x.say));
    if (s) s.visual = { type: "map", place: "Islamabad", lat: 33.68, lon: 73.05, country: "Pakistan", zoom: "country", label: "PAKISTAN" };
  }
  if (bare) return scenes.filter((x) => !["end", "outlets"].includes(x.visual.type));
  if (!usedOutlets && outletLine) {
    const endIdx = scenes.findIndex((s) => s.visual.type === "end");
    scenes.splice(endIdx > -1 ? endIdx : scenes.length, 0, { say: outletLine, highlight: ["first"], source: "SACHHH COVERAGE TRACKER", visual: { type: "outlets" } });
  }
  const end = scenes.find((s) => s.visual.type === "end")
    || { say: "Send this to someone who only sees one side of the news.", highlight: ["one side"], source: "", visual: { type: "end" } };
  return [...scenes.filter((s) => s.visual.type !== "end"), end];
}

export function buildMaterial(story, coverages, outletDir, maxChars = 4200, perOutlet = 680) {
  const parts = [];
  if (story.ai_summary) parts.push(`SACH SUMMARY: ${story.ai_summary}`);
  if (Array.isArray(story.key_points) && story.key_points.length) parts.push(`KEY POINTS: ${story.key_points.join(" | ")}`);
  const seen = new Set();
  // Newest reporting first: on a developing story the latest articles carry the current
  // facts (rescue finished, final toll), the earliest ones only the first alarm.
  const byNewest = [...coverages].sort((a, b) => Date.parse(b.published_at || 0) - Date.parse(a.published_at || 0));
  for (const c of byNewest) {
    if (seen.has(c.source_id)) continue;
    seen.add(c.source_id);
    const name = outletDir[c.source_id]?.name || c.source_id;
    const body = (c.full_content || c.summary || "").replace(/\s+/g, " ").slice(0, perOutlet);
    parts.push(`[${name}] HEADLINE: ${c.headline || ""}\n${body}`);
    if (parts.join("\n").length > maxChars) break;
  }
  return parts.join("\n\n");
}

// Everything the outlets wrote, for checking numbers and quotes. buildMaterial is
// shortened to fit the AI's limits, so checking against it rejected true facts that
// came from further down an article.
export function fullMaterial(story, coverages, outletDir) {
  return [buildMaterial(story, coverages, outletDir), story.title,
    ...coverages.map((c) => `${c.headline || ""}\n${c.summary || ""}\n${c.full_content || ""}`)].join("\n\n").replace(/[ \t]+/g, " ");
}

const ATTRIBUTED = /\b(?:says?|said|according to|claims?|claimed|told|calls?|called|argues?|insists?|maintains?|reiterat\w*|alleg\w*)\b/i;
export const refusedBefore = (say, refused) => !ATTRIBUTED.test(say) && refused.some((r) => overlap(r, say) > 0.6);

// "Petrol jumps today" about yesterday's news is wrong (24 Dec 2026). If the first report is from an
// earlier day in Pakistan, words that date it to today are taken out before any check runs.
const pktDay = (t) => new Date(new Date(t).getTime() + 5 * 3600000).toISOString().slice(0, 10);
export const notToday = (raw, story, now = Date.now()) => pktDay(story.published_at) === pktDay(now) ? raw
  : JSON.parse(JSON.stringify(raw).replace(/\s+(?:earlier today|today|tonight|this morning|this evening|right now)\b/gi, "").replace(/\b(?:Today|Tonight),?\s+([a-z])/g, (_, c) => c.toUpperCase()));

export async function writeScript(story, coverages, outletDir, outlets, hasPhoto, learnings = "") {
  // Groq's free limits only fit short material; Gemini can read far more of each article.
  const short = buildMaterial(story, coverages, outletDir);
  const long = buildMaterial(story, coverages, outletDir, 14000, 2400);
  const material = (p) => (p.name === "sach" ? long : short);
  const spoken = (d) => !d ? "only outlet so far"
    : d === "First" ? "first to report"
    : d.replace(/^\+(\d+)m$/, "$1 minutes later").replace(/^\+(\d+)h$/, (_, h) => `${h} hour${h === "1" ? "" : "s"} later`);
  const timeline = outlets.slice(0, 8).map((o) => `${o.name}: ${spoken(o.delayLabel)}`).join("\n") + `\n(${outlets.length} outlets in total)`;
  const outletLine = outlets.length < 2 ? "" : `${outlets[0].name} reported it first, out of ${outlets.length} outlets.`; // the card shows the rest
  let lastErr;
  // The checker can change its mind between tries. A line it refused once stays refused,
  // unless the new version says who is making the claim.
  const refused = [];
  for (let attempt = 0; attempt < 3; attempt++) {
    let model = "";
    try {
      const r = await llm((p) => prompt(story, material(p), timeline, learnings));
      const raw = notToday(r.out, story); model = r.model;
      const full = `${fullMaterial(story, coverages, outletDir)}\n${timeline}`;
      const body = validate(raw, full, outletLine, hasPhoto);
      const hooks = validate({ scenes: raw.hooks || [] }, full, "", hasPhoto, true);
      if (body.length < 5) { lastErr = new Error(`only ${body.length} usable scenes from ${model}`); continue; }
      const passed = new Set((await factCheck([...hooks, ...body], material)).filter((s) => {
        const again = !["end", "outlets"].includes(s.visual.type) && refusedBefore(s.say, refused);
        if (again) console.log(`  dropped (refused in an earlier try): ${s.say}`);
        return !again;
      }));
      refused.push(...[...hooks, ...body].filter((s) => !passed.has(s) && !["end", "outlets"].includes(s.visual.type)).map((s) => s.say));
      const hook = hooks.find((h) => passed.has(h));
      const rest = body.filter((s) => passed.has(s) && !(hook && overlap(hook.say, s.say) > 0.5) && !(hook?.visual.type === "stat" && s.visual.type === "stat" && digits(s.visual.value) === digits(hook.visual.value)));
      // Drop repeats with the final gate's own measure before trimming, so a line that repeats
      // the opening does not take the place of a new fact.
      const scenes = [];
      for (const s of hook ? [hook, ...rest] : rest) {
        if (!["outlets", "end"].includes(s.visual.type) && scenes.some((x) => !["outlets", "end"].includes(x.visual.type) && repeats(x.say, s.say) > 0.5)) { console.log(`  dropped (repeats an earlier line): ${s.say}`); continue; }
        scenes.push(s);
      }
      if (!hook) console.log("  no hook passed the checks; opening with the first scene");
      // About 25 seconds: drop the last facts first, never the opening, the outlets or the end.
      const count = () => scenes.reduce((n, s) => n + s.say.split(/\s+/).length, 0);
      while (count() > 68 && scenes.length > 5) {
        const i = scenes.findLastIndex((s, k) => k > 1 && !["outlets", "end"].includes(s.visual.type));
        if (i < 0) break;
        console.log(`  trimmed for length: ${scenes.splice(i, 1)[0].say}`);
      }
      if (scenes.length >= 5) {
        return {
          scenes,
          captionHook: (hook || scenes[0]).say,
          model,
          coverWord: typeof raw.cover_word === "string" ? raw.cover_word.trim().slice(0, 16) : "",
          coverStamp: typeof raw.cover_stamp === "string" ? raw.cover_stamp.trim().slice(0, 22) : "",
          coverSub: typeof raw.cover_sub === "string" && !HOME_ADDRESS.test(raw.cover_sub) ? raw.cover_sub.trim().slice(0, 72) : "",
        };
      }
      lastErr = new Error(`only ${scenes.length} scenes passed the fact check`);
    } catch (e) { lastErr = e; console.log(`script model failed: ${String(e.message).slice(0, 160)}`); }
  }
  throw lastErr;
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// Second pass: an independent check of every sentence (and what its card shows) against the
// articles. Wrong numbers, mixed-up facts, missing attribution and opinions are removed.
// If the check itself cannot run, nothing is returned, so an unchecked reel is never posted.
export async function factCheck(scenes, material) {
  const items = [];
  scenes.forEach((s, i) => {
    if (["outlets", "end"].includes(s.visual.type)) return;
    const v = s.visual;
    const card = v.type === "stat" ? `${v.approx ? v.approx + " " : ""}${v.value} ${v.label}` : v.type === "claim" ? `name tag "${v.who}", text "${v.text}"` : v.type === "quote" ? `${v.who}: "${v.text}"` : v.type === "list" ? (v.items || []).join("; ") : v.type === "stamp" ? `${v.text} ${v.sub || ""}` : v.type === "map" ? `map of ${v.place}${v.to?.place ? ` with arrow to ${v.to.place}` : ""}, labelled ${v.label || ""}` : v.type === "photo" ? `news photo: ${v.label || ""}` : "";
    items.push(`${i}. SAYS: ${s.say}${card ? `\n   CARD: ${card}` : ""}`);
  });
  const ask = (p) => `You are a strict fact-checker for a Pakistani news video. For each numbered line, compare SAYS and CARD with MATERIAL.
Mark ok=false if ANY of these is true:
- a fact, number or name does not match MATERIAL, or numbers are attached to the wrong thing (e.g. people rescued described as people seized)
- an accusation, blame or claim is stated as fact instead of being attributed to who made it
- it is a quote or claim but the sentence does not say who said it
- it changes or adds to what a named person said, asked or ordered, even by a few words, or joins two separate remarks into one (MATERIAL: the judge asked who runs the account; later, jail has no phone. Line: "the judge asked who runs the account from jail" is ok=false)
- it gives a remark to the wrong person, or reports second-hand words as if that person said them directly
- it gives an opinion or prediction not stated by a named source in MATERIAL
Shortening, or a plain synonym that keeps the meaning (operating/managing, noted/said), is ok=true. Otherwise ok=true.

MATERIAL:
${material(p)}

LINES:
${items.join("\n")}

Reply JSON only: {"verdicts":[{"n":0,"ok":true,"why":"short reason"}]}`;
  let res;
  try { res = (await llm(ask, 0)).out; }
  catch (e) { throw new Error(`fact check failed: ${e.message.slice(0, 120)}`); }
  // Some models reply with the bare list, or write n as "3.".
  const verdicts = (Array.isArray(res) ? res : Array.isArray(res?.verdicts) ? res.verdicts : []).filter((x) => x && typeof x === "object").map((x) => ({ n: parseInt(x.n, 10), ok: x.ok, why: x.why }));
  const bad = new Map(verdicts.filter((x) => x.ok !== true).map((x) => [x.n, x.why]));
  const checked = new Set(verdicts.map((x) => x.n));
  return scenes.filter((s, i) => {
    if (["outlets", "end"].includes(s.visual.type)) return true;
    if (!checked.has(i)) { console.log(`  dropped (not fact-checked): ${s.say}`); return false; }
    if (bad.has(i)) { console.log(`  dropped (fact check: ${bad.get(i)}): ${s.say}`); return false; }
    return true;
  });
}
