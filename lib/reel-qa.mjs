// Quality gate: a reel is posted only if it passes every hard rule below, and the AI
// reviewer (when it can run) does not block it. Each rule exists because a real reel
// broke it (see REEL_RULES.md).
import { spawnSync } from "child_process";
import { loadEnv } from "../config.mjs";

const env = loadEnv();
const STOP = new Set("about after again against also among another around because been before being between both could during each from have having into more most must only other over said says same should since some such than that their them then there these they this those through under until very were what when where which while will with would your report reports reported according officials official people pakistan country across".split(" "));
const norm = (t) => String(t || "").toLowerCase().replace(/[“”"‘’'`]/g, "").replace(/[^\p{L}\p{N}% ]/gu, " ").replace(/\s+/g, " ").trim();
const words = (t) => new Set(norm(t).split(" ").filter((w) => w.length > 3 && !STOP.has(w)).map((w) => w.replace(/s$/, "")));
// Where somebody lives is never shown or spoken, even when an outlet printed it. A sector or
// city is fine ("a house in Sector G-6"); a house, street, plot or flat number is not.
export const HOME_ADDRESS = /\b(?:house|h|plot|flat|apartment|bungalow|street|st|gali)\.?\s*(?:no\.?|number|#)?\s*[-:]?\s*\d+[a-z]?\b(?!\s*(?:%|percent|people|members|seats|votes|bills?|years?|days?|hours?))|\b[a-z][\s‑–-]?\d{1,2}\s*\/\s*\d\b/i;
export const overlap = (a, b) => { const A = words(a), B = words(b); return A.size && B.size ? [...A].filter((w) => B.has(w)).length / Math.min(A.size, B.size) : 0; };
const numbersIn = (t) => (String(t).match(/\d[\d,]*(?:\.\d+)?/g) || []).map((n) => n.replace(/,/g, ""));
// Numbers in the articles, however they are written: "Rs313" (no space) and "nine" count too.
// Decimals stay whole, so "Rs1.19" gives 1.19 and never 19.
const WORD_NUMS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50 };
const sourceNumbers = (t) => new Set([
  ...(String(t).match(/\d[\d,]*(?:\.\d+)?/g) || []).map((n) => n.replace(/,/g, "")),
  ...(String(t).toLowerCase().match(/\b[a-z]+\b/g) || []).filter((w) => WORD_NUMS[w]).map((w) => String(WORD_NUMS[w])),
]);
const JUNK = /appeared first on|\[…\]|\[\.\.\.\]|https?:\/\/|click here|subscribe|newsletter|©|all rights reserved|read more|also read|follow us/i;
const MONTH = /^(?:JANUARY|FEBRUARY|MARCH|APRIL|MAY|JUNE|JULY|AUGUST|SEPTEMBER|OCTOBER|NOVEMBER|DECEMBER)(?:[\s-]|$)/i;
const META = new Set(["outlets", "headlines", "end"]);

function probe(file) {
  const dur = Number(spawnSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file], { encoding: "utf8" }).stdout.trim());
  const black = spawnSync("ffmpeg", ["-v", "info", "-i", file, "-vf", "blackdetect=d=0.8:pix_th=0.12", "-an", "-f", "null", "-"], { encoding: "utf8" }).stderr || "";
  const blackSecs = [...black.matchAll(/black_duration:([\d.]+)/g)].reduce((n, m) => n + Number(m[1]), 0);
  const vol = spawnSync("ffmpeg", ["-v", "info", "-i", file, "-af", "volumedetect", "-vn", "-f", "null", "-"], { encoding: "utf8" }).stderr || "";
  const meanDb = Number(vol.match(/mean_volume:\s*(-?[\d.]+) dB/)?.[1] ?? -99);
  // Frozen picture: long stretches where nothing on screen changes.
  const frz = spawnSync("ffmpeg", ["-v", "info", "-i", file, "-vf", "freezedetect=n=0.003:d=4", "-an", "-f", "null", "-"], { encoding: "utf8" }).stderr || "";
  const frozen = [...frz.matchAll(/freeze_duration:\s*([\d.]+)/g)].map((m) => Number(m[1]));
  return { dur, blackSecs, meanDb, longestFreeze: Math.max(0, ...frozen) };
}

// Hard rules. Any failure = not posted.
export function checkRules({ scenes, material, images, file }) {
  const fails = [];
  const facts = scenes.filter((s) => !META.has(s.visual.type));
  const mat = norm(material);
  const matNums = sourceNumbers(material);

  if (facts.length < 3) fails.push(`only ${facts.length} fact scenes (need 3+)`);
  for (let i = 0; i < facts.length; i++) for (let j = i + 1; j < facts.length; j++) {
    if (overlap(facts[i].say, facts[j].say) > 0.5) fails.push(`repeats itself: "${facts[j].say.slice(0, 60)}" restates scene ${i + 1}`);
  }
  for (const s of scenes) {
    const say = s.say || "";
    if (HOME_ADDRESS.test([say, s.visual.text, s.visual.sub, s.visual.value, s.visual.label, s.visual.place, s.visual.to?.place, s.visual.who, ...(s.visual.items || [])].filter(Boolean).join(" . "))) fails.push("shows a home address");
    if (!META.has(s.visual.type)) for (const m of say.matchAll(/[“"]([^”"]{12,})[”"]/g)) if (!mat.includes(norm(m[1]))) fails.push(`quotation marks around words no report has: "${m[1].slice(0, 50)}"`);
    if (JUNK.test(say)) fails.push(`junk text on screen: "${say.slice(0, 60)}"`);
    if (!META.has(s.visual.type) && !/^["“‘]?[A-Z0-9]/.test(say)) fails.push(`starts mid-sentence: "${say.slice(0, 60)}"`);
    if (!META.has(s.visual.type) && !/[.!?]["”’]?$/.test(say)) fails.push(`unfinished sentence: "${say.slice(-60)}"`);
    if (say.split(/\s+/).length > 28) fails.push(`line too long to follow (${say.split(/\s+/).length} words)`);
    // "an increase of Rs1." is cut off; "petrol unchanged at Rs301." is a whole price.
    if (/(?:\bRs\.?|PKR|\$)\s?\d{1,2}\.$/i.test(say)) fails.push(`amount cut off: "${say.slice(-40)}"`);
    const v = s.visual;
    // Every number shown or spoken must be in the outlets' reporting, written the same way.
    if (!META.has(v.type)) for (const n of [...numbersIn(say), ...numbersIn(v.value || ""), ...numbersIn(v.text || "")]) {
      if (!matNums.has(n) && !/^(?:19|20)\d\d$/.test(n)) fails.push(`number ${n} not found in any outlet's report`);
    }
    if (v.type === "stamp") {
      if (MONTH.test(String(v.text || ""))) fails.push(`stamp is just a date: ${v.text}`);
      if (!norm(say).includes(norm(v.text))) fails.push(`stamp "${v.text}" is not in its sentence`);
    }
    if (v.type === "quote" && !mat.includes(norm(v.text))) fails.push(`quote not found word-for-word in sources: "${String(v.text).slice(0, 50)}"`);
  }
  if (images !== undefined && (images?.length || 0) < 4) fails.push(`only ${images?.length || 0} photos (need 4+)`);
  if (file) {
    const p = probe(file);
    if (!(p.dur >= 14 && p.dur <= 50)) fails.push(`length ${p.dur.toFixed(0)}s (must be 14-50s)`);
    if (p.blackSecs > 1.5) fails.push(`${p.blackSecs.toFixed(1)}s of black/empty screen`);
    if (p.meanDb < -40) fails.push(`audio almost silent (${p.meanDb} dB)`);
    if (p.longestFreeze > 6) fails.push(`picture frozen for ${p.longestFreeze.toFixed(1)}s`);
  }
  return [...new Set(fails)];
}

// AI reviewer: a free Groq model with its own daily quota (not used by the news pipeline).
// It reads the script against the sources like an editor. If it cannot run, the hard
// rules alone decide.
// Its per-minute limit is small (2,000 tokens), so it gets the reel lines only; facts are
// already checked against the sources by the hard rules above.
const REVIEW_MODELS = ["openai/gpt-oss-safeguard-20b", "openai/gpt-oss-20b"];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export async function aiReview({ story, scenes }) {
  const key = env.GROQ_API_KEY || process.env.GROQ_API_KEY;
  if (!key) return { ran: false, reason: "no GROQ_API_KEY" };
  const lines = scenes.filter((s) => !META.has(s.visual.type)).map((s, i) => `${i + 1}. [${s.visual.type}${s.visual.value ? ` ${s.visual.value} ${s.visual.label || ""}` : s.visual.text ? ` ${s.visual.text}` : ""}] ${s.say} (source: ${s.source})`).join("\n");
  const prompt = `Final editor check for a 25-second news reel by SACHHH, a neutral Pakistani news account. Each line shows as big captions over simple graphics; the card is in [brackets]. All lines are quoted from the named outlets.
BLOCK if any: an accusation or opinion is stated as fact with no one credited; a line makes no sense alone (e.g. "The division said..." with no idea which division) or the reel leaves a viewer confused about what happened; two lines say the same thing; a card is unrelated or misleading for its line; it could be defamatory, inflammatory or graphic. Otherwise POST.
Score 1-10 for how clear and interesting it is.
HEADLINE: ${story.title}
LINES:
${lines}
JSON only: {"verdict":"post"|"block","score":n,"problems":["line N: reason"]}`;
  for (const model of REVIEW_MODELS) {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const r = await fetch("https://api.groq.com/openai/v1/chat/completions", {
          method: "POST",
          headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
          body: JSON.stringify({ model, messages: [{ role: "user", content: prompt }], temperature: 0, max_completion_tokens: 700, reasoning_effort: "low", response_format: { type: "json_object" } }),
          signal: AbortSignal.timeout(60000),
        });
        if (r.status === 429) {
          const body = await r.text();
          const secs = Number(body.match(/try again in ([\d.]+)s/)?.[1] || 99);
          if (/per minute|TPM|RPM/.test(body) && secs < 65) { await wait((secs + 1) * 1000); continue; }
          console.log(`  reviewer ${model}: out of daily quota`);
          break;
        }
        if (!r.ok) { console.log(`  reviewer ${model}: ${r.status}`); break; }
        const out = JSON.parse((await r.json()).choices[0].message.content);
        return { ran: true, model, verdict: out.verdict === "block" ? "block" : "post", score: Number(out.score) || 0, problems: Array.isArray(out.problems) ? out.problems.slice(0, 8) : [] };
      } catch (e) { console.log(`  reviewer ${model}: ${String(e.message).slice(0, 100)}`); break; }
    }
  }
  return { ran: false, reason: "reviewer models unavailable" };
}

export async function qualityGate({ story, scenes, material, images, file }) {
  const rules = checkRules({ scenes, material, images, file });
  const ai = await aiReview({ story, scenes });
  const blocked = rules.length > 0 || (ai.ran && (ai.verdict === "block" || ai.score < 6));
  return { pass: !blocked, rules, ai };
}
