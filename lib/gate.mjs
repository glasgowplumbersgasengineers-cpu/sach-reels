// Editorial gate — ported from SACH auto-post-instagram/index.ts (regexes), with the
// LLM call routed through the pluggable provider (Ollama local by default — free, no limits).
import { callLLM } from "./llm.mjs";

// Back-compat alias: some code/tests import callGroq.
export const callGroq = callLLM;

// Pakistan geography/entity keywords — must contain at least one.
const PAK_TITLE_RE = /\b(?:pakistan|pakistani|islamabad|karachi|lahore|peshawar|quetta|faisalabad|rawalpindi|multan|gujranwala|hyderabad|sialkot|sukkur|gwadar|cpec|punjab|sindh|kpk|k-p\b|baloch|gilgit|azad kashmir|mirpur|imran|nawaz|shehbaz|bilawal|zardari|maryam|gandapur|fazlur|rana\s+sanaullah|pti|pmln|pml-n|ppp|mqm|jui|anp|sbp|fbr|fia|nab|isi|ispr|secp|ogra|nepra|wapda|ptcl|suparco|rupee|kse|psx|nadra|pemra|pta|ecp)\b/i;

// Junk/celebrity/sports/entertainment guard.
const JUNK_TITLE_RE = [
  /\b(?:pete davidson|elsie hewitt|kim kardashian|kanye|taylor swift|beyonce|rihanna|drake)\b/i,
  /\b(?:celebrity|showbiz|bollywood|hollywood|actor|actress|singer|pop star)\b/i,
  /\b(?:dating|breakup|divorce|wedding|marriage|engagement)\b.*\b(?:star|celeb|singer|actor)/i,
  /\b(?:album|concert|tour|music video|box office|streaming|netflix|hulu)\b/i,
  /\b(?:fashion week|red carpet|award show|grammy|oscar|bafta|billboard)\b/i,
  /\b(?:psl|t20|cricket|odi|test match|wicket|batting|bowling|icc|pcb)\b/i,
  /\b(?:football|soccer|fifa|goal|match|league|stadium|medal|olympics)\b/i,
  /\b(?:tv\s+premiere|film\s+premiere|cinema\s+release|drama\s+premiere|eid\s+premiere)\b/i,
  /\b(?:lollywood|drama\s+serial|eid\s+(?:special\s+)?(?:film|drama|telefilm)|web\s+series)\b/i,
  /\b(?:to\s+make\s+(?:its\s+)?tv|makes?\s+(?:its\s+)?tv\s+debut|airs?\s+on\s+(?:geo|ary|hum|express\s+tv))\b/i,
  /\b(?:shares\s+emotional\s+(?:update|message|tribute)|opens\s+up\s+about|breaks\s+silence\s+(?:on|about))\b/i,
  /\b(?:reportedly\s+(?:declared|found|gone)\s+missing)\b/i,
  /\b(?:sparks?\s+(?:dating\s+)?rumou?rs?|fuels?\s+dating\s+speculation)\b/i,
];

export function hasPakistanAngle(text) { return PAK_TITLE_RE.test(text || ""); }
export function isJunk(text) { return JUNK_TITLE_RE.some((r) => r.test(text || "")); }

// Deterministic + AI editorial gate on a candidate clip.
// NOTE: video-driven design — the source is already a whitelisted PK news channel, so the
// Pakistan-angle test is NOT required (and would wrongly drop Urdu-script transcripts, which
// the Latin regex can't match). Gate = junk filter + Groq hard-news YES/NO. Pakistan angle,
// when detectable in the (often-English) title, is a bonus signal only.
// Returns { pass, reason }.
export async function editorialGate({ title, transcript }) {
  if (isJunk(title)) return { pass: false, reason: "junk_title" };

  // AI editorial confirmation. Fail-open only on API outage. Handles Urdu/English transcripts.
  const prompt = `You are a senior editor for a Pakistani news channel. Is the following broadcast segment a substantive, event-driven HARD-NEWS story (politics, economy, security, world affairs, policy, courts, governance)? The audio may be in Urdu. Reject sports, celebrity, showbiz, entertainment, weather-only, talk-show chit-chat, ads, channel promos.\n\nTitle: "${title}"\nTranscript excerpt: "${transcript.slice(0, 800)}"\n\nReply ONLY "YES" or "NO".`;
  const verdict = await callGroq(prompt, 5);
  if (verdict && /^\s*no/i.test(verdict)) return { pass: false, reason: "ai_rejected" };
  return { pass: true, reason: "ok" };
}
