// Makes one swipe post in the cloud and posts it to @sachhh.pk. The PC can be off.
// node auto-swipe.mjs [--go] [--story <id>]     without --go nothing is published
// Every rule here is one a person used to check by hand (see SWIPE_POSTS.md). If no story passes, nothing is posted.
import fs from "fs";
import path from "path";
import { spawnSync } from "child_process";
import { fileURLToPath } from "url";
import { SUPABASE, rest, enrich, loadOutletDirectory } from "./lib/story-data.mjs";
import { llm, factCheck, notToday, badQuote } from "./lib/reel-script.mjs";
import { HOME_ADDRESS, overlap } from "./lib/reel-qa.mjs";
import { renderSwipe } from "./lib/swipe-post.mjs";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const arg = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : ""; };
const go = process.argv.includes("--go"), H = 3600000;
const pkt = new Date(Date.now() + 5 * H), day = pkt.toISOString().slice(0, 10);
const AI_LINE = "ℹ️ Made by AI from public news reports. Bias ratings are our AI's opinion and can be wrong. We are not linked to any outlet, party or government, and no offence is meant. Spot a mistake? Message us and we will fix it.";

// What changes ordinary people's money, papers, health or rights. Attacks and party fights are left out:
// those need a person's eye.
export const PEOPLE = /\b(?:petrol|diesel|fuel|lpg|gas|electricity|load-?shedding|tariffs?|bills?|prices?|inflation|flour|wheat|sugar|ghee|tax(?:es|ed)?|salar(?:y|ies)|pension(?:s|ers)?|wages?|jobs?|visas?|passports?|cnic|nadra|bisp|loans?|schools?|exams?|students?|holidays?|fees?|fines?|medicines?|drugs? regulator|drap|vaccin\w*|polio|dengue|smog|floods?|snow\w*|rain|weather|banks?|sbp|internet|mobile|pta|traffic|licen[cs]es?|trains?|railways?|flights?|airports?|hajj|umrah|solar|water|subsid\w*|remittances?|overseas pakistanis|consumers?|recall|alert|scam|fraud|deadline)\b/i;
export const AVOID = /\b(?:terroris\w*|militants?|martyr\w*|kill\w*|attack\w*|airstrikes?|blast|bomb\w*|rape\w*|murder\w*|blasphemy|suicide|treason|fitna|condemn\w*|tribute|anniversary|felicitat\w*|condol\w*|calls? on|meets?|lauds?|hails?|reaffirms?|stresses|urges|vows?|pti|pml-?n|ppp|jui|imran khan|cricket|psl)\b/i;
const OBJECTS = [["nozzle", /petrol|diesel|fuel price/i], ["bulb", /electric|power tariff|load-?shedding|nepra/i], ["flour-sack", /\bflour\b/i], ["id-card", /cnic|nadra|identity card/i], ["container-ship", /\bexports?|\bimports?|shipping|\bports?\b/i], ["gavel", /court|verdict|judge/i]];

const clean = (t) => String(t || "").toLowerCase().replace(/[“”"‘’'`]/g, "").replace(/[^\p{L}\p{N}%.,$ ]/gu, " ").replace(/\s+/g, " ").trim();
const nums = (t) => (String(t).match(/\d[\d,]*(?:\.\d+)?/g) || []).map((n) => n.replace(/,/g, ""));
const WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 };
const numbersOf = (t) => new Set([...nums(t), ...(String(t).toLowerCase().match(/\b[a-z]+\b/g) || []).filter((w) => WORDS[w]).map((w) => String(WORDS[w]))]);

// Everything a reader sees, checked against what the outlets wrote. Returns the problems, empty when fine.
export function problems(d, texts) {
  const bad = [], all = texts.join("\n"), have = numbersOf(all), mat = clean(all);
  const slides = d.slides || [];
  if (!Array.isArray(d.cover?.lines) || d.cover.lines.length < 2 || d.cover.lines.length > 3) bad.push("cover needs 2 or 3 lines");
  if (slides.length !== 3) bad.push("exactly 3 slides needed");
  for (const s of [d.cover || {}, ...slides, d.last || {}]) for (const l of s.lines || []) { const n = String(l).replace(/\*/g, "").trim().length; if (n < 9 || n > 23) bad.push(`headline line "${l}" has ${n} characters, must be 10 to 22`); }
  for (const s of slides) {
    if ((s.lines || []).length !== 2) bad.push("each slide needs 2 headline lines");
    if ((s.panels || []).length !== 2) bad.push("each slide needs exactly 2 panels");
    for (const p of s.panels || []) { if (!Array.isArray(p) || p.length !== 2) { bad.push("a panel is [big, small]"); continue; } if (String(p[0]).length > 15 || !p[0]) bad.push(`panel title "${p[0]}" must be 1 to 15 characters`); if (String(p[1]).length > 115 || String(p[1]).length < 15) bad.push(`panel text must be 15 to 95 characters: "${p[1]}"`); }
  }
  if (!d.caption || d.caption.length < 120 || d.caption.length > 700) bad.push("caption must be 120 to 700 characters");
  const seen = [d.cover?.stat, ...(d.cover?.lines || []), ...slides.flatMap((s) => [...(s.lines || []), ...(s.panels || []).flat()]), ...(d.last?.lines || []), d.last?.text, d.caption].filter(Boolean);
  for (const t of seen) {
    for (const n of nums(t)) if (!have.has(n)) bad.push(`number ${n} is not in any report`);
    if (HOME_ADDRESS.test(t)) bad.push("shows a home address");
    if (badQuote(t, mat)) bad.push(`quotation marks around words no report has: ${String(t).slice(0, 60)}`);
    if (/[‐-―]/.test(t) || /https?:|www\./i.test(t)) bad.push(`no long dashes or links: ${String(t).slice(0, 60)}`);
    if (/\b(?:shocking|you won.t believe|breaking|must see)\b/i.test(t)) bad.push("no hype words");
  }
  if (d.cover?.stat && /^\d+$/.test(d.cover.stat.trim())) bad.push(`cover.stat "${d.cover.stat}" is a bare number: add what it counts, e.g. "15 days", or use a word`);
  // The main claim must stand on two outlets: every number on the cover has to be in at least two of them.
  for (const n of new Set([d.cover?.stat, ...(d.cover?.lines || [])].flatMap((t) => nums(t || "")))) if (texts.filter((t) => numbersOf(t).has(n)).length < 2) bad.push(`cover number ${n} is in only one outlet's report`);
  return [...new Set(bad)];
}

const GOOD = `GOOD EXAMPLES (another story, copy the style, never the facts):
cover "20kg flour bag / in Peshawar / *now Rs4,100". Also good: "No birth certificate? / *Get your ID card / by 30 June 2027".
slide "Flour is up Rs600 / *in just 10 days": ["Rs4,100","is the price of a *20kg bag* of fine flour in Peshawar"], ["Rs2,520","is the price *fixed by the KP government* for the same bag"]
slide "Why is it going up? / *Two sides disagree": ["KP traders say","Punjab stopped the flour. Trucks fell from *300 a day* to *four or five*."], ["Punjab says","There is *no official ban* on sending wheat to KP."]
last "What does flour / *cost in your area?"
BAD: "Four medicines fake / Recall ordered / For doctors' use" (three loose labels), "Public advice / Buy from licensed" (cut off), "Recall steps / Three days" (labels), "spurious" (nobody says it: use "fake").`;
export const ask = (story, material, names, object, feedback, last) => `You make a 6-slide Instagram swipe post for SACHHH, a neutral Pakistani news account. Readers are ordinary people in Pakistan. Simple English, short words, no opinion, no hype.
Use ONLY facts in MATERIAL. Never add a word to what a person or body said. A claim or accusation always says who makes it. If outlets disagree, show both and say who says what. Never name a private person. Do not name news outlets in the slides: the source line does that.
If the reports give advice, copy that advice exactly and give all of it that matters; never add your own.
Write only things that are true whenever the post is read: no "today", "yesterday" or "tomorrow", give the date instead.
"cover.lines": 3 lines, 12 to 20 characters each, about the same length, together one clear headline that says what changed for people. Not a question unless the answer is on the next slides. Start the most important line with * . Read the lines aloud in order: they must sound like one normal sentence, or a short question and its answer, never a list of labels. The same goes for every slide headline.
${GOOD}
${object ? "" : `"cover.stat": the one number (with unit, e.g. "Rs303", "15 days") or one short word (max 9 characters) that sums up the story. It is shown huge above the headline. Never a bare number: "15 days" or "Rs303", not "15", and not something the headline already says.\n`}"slides": exactly 3: what happened / what it means for you / the key numbers, or what to do, or what is not known yet. No fact twice. Each has "lines" (2 lines, 12 to 20 characters each, the second starts with *) and "panels" (exactly 2, each [title of 1 to 13 characters, one sentence of 40 to 95 characters]). Put *stars* round the 2 to 5 most important words of the sentence. "from": the outlets that reported it, from this list: ${names.join(", ")}.
"last": {"lines":[2 lines, 12 to 20 characters, a question people can answer in a comment or "Send this to" someone it helps],"text":"max 60 characters"}. Never ask people to blame anyone.
"caption": 3 to 5 short sentences with the facts and one question at the end. No hashtags, no links.
"tags": 3 hashtags about this story, one word each, no #.
"useful": 0 to 8. Give 0, 1 or 2 each for: affects many people's money, safety, papers or rights / has a number, date or record / gives something to do or know now / people would send it to someone. Be strict.
${feedback ? `YOUR LAST DRAFT:\n${JSON.stringify(last)}\nIt was refused. Change only what is needed to fix these, and keep the rest:\n- ${feedback.join("\n- ")}\n` : ""}
STORY: ${story.title}
MATERIAL:
${material}

JSON only: {"useful":0,"cover":{"lines":["","",""]${object ? "" : ',"stat":""'}},"slides":[{"lines":["",""],"panels":[["",""],["",""]],"from":[""]}],"last":{"lines":["",""],"text":""},"caption":"","tags":["","",""]}`;

async function review(d, material) {
  const lines = [`COVER: ${d.cover.stat ? `(${d.cover.stat}) ` : ""}${d.cover.lines.join(" / ")}`, ...d.slides.flatMap((s) => [`SLIDE: ${s.lines.join(" / ")}`, ...s.panels.map((p) => `  ${p.join(": ")}`)]), `LAST: ${d.last.lines.join(" / ")}`].join("\n");
  const { out } = await llm(() => `You are the last editor before a neutral Pakistani news post goes out. Compare it with MATERIAL.
Block it only for a real problem a reader would be misled or harmed by. A six-slide post cannot carry every detail, so a missing detail is fine unless its absence changes the meaning. Block it if: the headline promises more than the facts give; a fact is wrong, out of date or missing the context that changes its meaning; a claim has no speaker; a company or person is linked to wrongdoing and their denial in MATERIAL is left out of both the slides and the caption; a line makes no sense alone; one side of a dispute is missing although MATERIAL has it; it could be defamatory or cause harm.
POST:\n${lines}\nCAPTION: ${d.caption}\n\nMATERIAL:\n${material}\n\nAlso read each headline (COVER, SLIDE, LAST) aloud as one line. If an ordinary reader would not understand it at once, or it is a string of labels, or it is cut off, list it as "serious" and quote it.
List every problem with how serious it is: "serious" only if a reader would believe something false, be harmed, or someone would be treated unfairly, or a headline fails the test above; otherwise "small".
JSON only: {"problems":[{"level":"serious"|"small","why":"..."}]}`, 0);
  if (!Array.isArray(out?.problems)) return ["the editor gave no clear answer"];
  for (const x of out.problems) console.log(`  editor (${x?.level}): ${String(x?.why).slice(0, 220)}`);
  return out.problems.filter((x) => x?.level !== "small").map((x) => String(x?.why || x));
}

async function build(story, coverages, dir) {
  const outletDir = loadOutletDirectory(ROOT), byOutlet = new Map();
  for (const c of await enrich(coverages)) {
    if (overlap(`${c.headline} ${c.summary || ""}`, story.title) < 0.3) continue; // filed under this story by mistake
    const text = `${c.headline}\n${c.full_content || c.summary || ""}`;
    if (text.length > (byOutlet.get(c.source_id)?.length || 0)) byOutlet.set(c.source_id, text);
  }
  const solid = [...byOutlet].filter(([, t]) => t.length > 350);
  if (solid.length < 2) return { why: `only ${solid.length} outlet with a full report` };
  const texts = [...byOutlet.values()], name = (id) => outletDir[id]?.name || id, names = [...byOutlet.keys()].map(name);
  const material = (p) => solid.slice(0, 4).map(([id, t]) => `[${name(id)}]\n${t.slice(0, p?.name === "sach" ? 3000 : 1300)}`).join("\n\n");
  const object = OBJECTS.find(([, re]) => re.test(story.title))?.[0];
  let feedback = null, last = null;
  for (let i = 0; i < 6; i++) {
    let d;
    try { d = notToday((await llm((p) => ask(story, material(p), names, object, feedback, last), 0.4, { long: true, only: "sach" }) /* only Gemini writes well enough; the others check */).out, story); d = JSON.parse(JSON.stringify(d).replace(/[\u2010\u2011]/g, "-").replace(/\s*[\u2012-\u2015]\s*/g, ", "));
      // It sometimes answers "line one / line two" in one string.
      for (const s of [d.cover, ...(d.slides || []), d.last]) if (Array.isArray(s?.lines)) s.lines = s.lines.flatMap((l) => String(l).split(/\s+\/\s+/)); last = d; } catch (e) { return { why: `no AI available: ${e.message.slice(0, 100)}`, stop: true }; }
    if (Number(d.useful) < 5) return { why: `only ${d.useful}/8 useful to people` };
    feedback = problems(d, texts);
    if (!object && !(d.cover?.stat && d.cover.stat.length <= 9)) feedback.push("cover.stat is needed, max 9 characters");
    if (feedback.length) { console.log(`  try ${i + 1}: ${feedback.join("; ").slice(0, 400)}`); continue; }
    const say = (t) => ({ say: String(t).replace(/\*/g, ""), source: "", visual: { type: "stamp", text: "" } });
    const claims = [say(d.cover.lines.join(" ")), ...d.slides.flatMap((s) => [say(s.lines.join(" ")), ...s.panels.map((p) => say(`${p[0]}: ${p[1]}`))]), ...d.caption.split(/(?<=[.!])\s+/).filter((x) => !x.endsWith("?")).map(say)];
    try {
      const kept = new Set(await factCheck(claims, material));
      feedback = claims.filter((c) => !kept.has(c)).map((c) => `not supported by the reports: "${c.say}"`);
      if (!feedback.length) feedback = await review(d, material({ name: "groq" }));
    } catch (e) { return { why: `the checks could not run: ${e.message.slice(0, 100)}`, stop: true }; }
    if (feedback.length) { console.log(`  try ${i + 1}: ${feedback.join("; ").slice(0, 500)}`); continue; }

    const src = (s) => { const f = (s.from || []).filter((n) => names.includes(n)); return `Source: ${(f.length ? f : names).slice(0, 3).join(", ")}`; };
    const order = ["government", "establishment", "opposition", "anti-establishment", "independent", "partisan"], rank = (l) => (order.indexOf(l) + 1) || 9;
    const outlets = [...byOutlet.keys()].map((id) => [name(id), outletDir[id]?.leaning ?? "unknown"]).sort((a, b) => rank(a[1]) - rank(b[1])).slice(0, 8);
    const post = { handle: "sachhh.pk", slides: [
      { ...(object ? { object } : { stat: d.cover.stat }), lines: d.cover.lines },
      ...d.slides.map((s) => ({ lines: s.lines, panels: s.panels, source: src(s) })),
      { lines: ["Who covered this", "*and where they lean"], outlets, source: "Leanings are Sachhh's own ratings" },
      { ...(object ? { object } : {}), lines: d.last.lines, panels: [[object ? "" : "@sachhh.pk", `${d.last.text} Follow *${object ? "@sachhh.pk" : "us"}* for news that affects you.`]] },
    ] };
    try { await renderSwipe(post, dir).catch((e) => { if (!/Command failed/.test(e.message)) throw e; fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 }); return renderSwipe(post, dir); }); } catch (e) { feedback = [`does not fit: ${e.message}. Use shorter text there`]; console.log(`  try ${i + 1}: ${feedback[0]}`); continue; }
    const tags = [...new Set([...(d.tags || []).slice(0, 3).map((t) => String(t).replace(/[^A-Za-z0-9]/g, "")).filter((x) => x && !/^pakistan(news)?$/i.test(x)), "Pakistan", "PakistanNews"])].slice(0, 5);
    const caption = `${d.caption.trim()}\n\nSources: ${names.join(", ")}.\n\n${AI_LINE}\n\n${tags.map((t) => `#${t}`).join(" ")}`;
    return { post, caption };
  }
  return { why: "no version passed every check" };
}

const publish = (dir, id) => spawnSync(process.execPath, ["publish-swipe.mjs", dir, "--story-id", id, ...(go ? ["--go"] : [])], { cwd: ROOT, stdio: "inherit", timeout: 400000 }).status === 0;
const save = (dir, post, caption) => { fs.writeFileSync(path.join(dir, "post.json"), JSON.stringify(post, null, 1)); fs.writeFileSync(path.join(dir, "caption.txt"), caption); };

async function main() {
  const since = (h) => new Date(Date.now() - h * H).toISOString();
  const used = [...await rest("social_posts?select=story_id&order=posted_at.desc&limit=400"), ...await rest("reel_posts?select=story_id&order=posted_at.desc&limit=400")].map((r) => r.story_id);
  // Posts the owner already approved for a fixed evening go first.
  const q = path.join(ROOT, "swipe-queue", `${arg("--queue") || day}.json`);
  if (!arg("--story") && (pkt.getUTCHours() >= 17 || arg("--queue")) && fs.existsSync(q)) {
    const { story_id, post, caption } = JSON.parse(fs.readFileSync(q, "utf8"));
    if (!used.includes(story_id)) {
      console.log(`Approved post for ${day}`);
      const dir = path.join(ROOT, "out", "swipe", `queue-${day}`);
      await renderSwipe(post, dir); save(dir, post, caption);
      if (go) process.exitCode = publish(dir, story_id) ? 0 : 1;
      return;
    }
  }
  let list;
  const F = "id,title,topic,published_at,editorial_score,importance_score,editorial_flag";
  if (arg("--story")) list = await rest(`stories?select=${F}&id=eq.${arg("--story")}`);
  else {
    const ids = (await rest(`social_posts?select=story_id&posted_at=gte.${since(72)}`)).concat(await rest(`reel_posts?select=story_id&posted_at=gte.${since(48)}`)).map((r) => r.story_id).filter(Boolean);
    const recent = ids.length ? (await rest(`stories?select=title&id=in.(${ids.join(",")})`)).map((r) => r.title) : [];
    list = (await rest(`stories?select=${F}&created_at=gte.${since(12)}&published_at=gte.${since(14)}&editorial_score=gte.6&limit=300`))
      .filter((s) => !s.editorial_flag && s.topic !== "Sports" && !used.includes(s.id) && !AVOID.test(s.title) && !recent.some((t) => overlap(t, s.title) >= 0.4));
  }
  const covs = list.length ? await rest(`coverages?select=story_id,source_id,published_at,url,headline,summary,full_content&story_id=in.(${list.map((s) => s.id).join(",")})`) : [];
  const of = (s) => covs.filter((c) => c.story_id === s.id), count = (s) => new Set(of(s).map((c) => c.source_id)).size;
  // Stories about daily life first; other big ones follow and must still earn 5 of 8 for usefulness.
  const score = (s) => (PEOPLE.test(s.title) ? 15 : 0) + s.editorial_score * 3 + (s.importance_score || 0) + Math.min(count(s), 6) * 4 - (Date.now() - Date.parse(s.published_at)) / H;
  list = list.filter((s) => count(s) >= 2).sort((a, b) => score(b) - score(a)).slice(0, 6);
  console.log(`${list.length} stories to try`);
  for (const s of list) {
    console.log(`Story: ${s.title} (${count(s)} outlets)`);
    const dir = path.join(ROOT, "out", "swipe", `${day}-${s.id.slice(0, 8)}`);
    const r = await build(s, of(s), dir);
    if (!r.post) { console.log(`  skipped: ${r.why}`); fs.rmSync(dir, { recursive: true, force: true }); if (r.stop) break; continue; }
    save(dir, r.post, r.caption);
    console.log(JSON.stringify(r.post.slides.map((x) => [x.stat || x.object || "", x.lines, x.panels || x.outlets])), `\n${r.caption}`);
    if (go) process.exitCode = publish(dir, s.id) ? 0 : 1; else console.log("Test only: nothing published");
    return;
  }
  console.log("Nothing good enough: no swipe post this time");
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
