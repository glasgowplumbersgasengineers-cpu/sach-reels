// Segment selection. Groq picks one self-contained CLIP_MIN..CLIP_MAX window from the
// transcript, snapped to caption boundaries, then a 2nd Groq call verifies it stands alone.
import { callGroq } from "./gate.mjs";
import { CLIP_MIN_SEC, CLIP_MAX_SEC, PAD_START_SEC, PAD_END_SEC, STRICT_VERIFY } from "../config.mjs";

// caps: merged segments [{text,startTime,endTime}]
// returns { ok, start, end, headline, captions } or { ok:false, reason }
export async function selectSegment(caps, title) {
  if (!caps.length) return { ok: false, reason: "no_transcript" };

  // Number the segments so the LLM can return boundary indices (keeps cuts on sentence edges).
  const numbered = caps
    .map((c, i) => `${i}: [${c.startTime.toFixed(1)}-${c.endTime.toFixed(1)}] ${c.text}`)
    .join("\n");

  const prompt = `You are a short-form news video editor. Below is a numbered, timestamped transcript of a Pakistani news broadcast.\n\nPick the SINGLE most impactful, self-contained span that lasts between ${CLIP_MIN_SEC} and ${CLIP_MAX_SEC} seconds. It must START at the beginning of a sentence and END at the completion of a thought.\n\nTranscript:\n${numbered}\n\nReply ONLY as compact JSON: {"start_index": <int>, "end_index": <int>, "headline": "<<=80 char punchy English headline>"}`;

  const raw = await callGroq(prompt, 200);
  if (!raw) return { ok: false, reason: "groq_unavailable" };

  let pick;
  try { pick = JSON.parse(raw.match(/\{[\s\S]*\}/)[0]); }
  catch { return { ok: false, reason: "bad_groq_json" }; }

  // Keep the LLM's chosen START (the hook); don't trust its end — clamp to a caption
  // boundary inside CLIP_MAX so the clip is always a valid length even if the model overshoots.
  let si = Math.max(0, Math.min(caps.length - 1, pick.start_index | 0));
  const last = caps[caps.length - 1].endTime;

  // pull start earlier if there isn't CLIP_MIN of material left after it
  while (si > 0 && last - caps[si].startTime < CLIP_MIN_SEC) si--;

  // grow end to the furthest caption still within CLIP_MAX of the start
  let ei = si;
  for (let j = si; j < caps.length; j++) {
    if (caps[j].endTime - caps[si].startTime <= CLIP_MAX_SEC) ei = j; else break;
  }

  let start = Math.max(0, caps[si].startTime - PAD_START_SEC);
  let end = caps[ei].endTime + PAD_END_SEC;
  let headline = (pick.headline || title || "").slice(0, 85).trim();

  let dur = end - start;
  if (dur < CLIP_MIN_SEC - 5) return { ok: false, reason: `too_short_${dur.toFixed(0)}s` };
  if (!headline) return { ok: false, reason: "no_headline" };

  // Captions for the cut, rebased to clip-local time.
  const clipCaps = caps
    .slice(si, ei + 1)
    .map((c) => ({ text: c.text, startTime: Math.max(0, c.startTime - start), endTime: c.endTime - start }));

  // Verify self-contained (SAFE/UNCERTAIN). In STRICT_VERIFY mode drop on UNCERTAIN;
  // otherwise it's advisory (recorded on the clip for review during Phase A).
  const segText = clipCaps.map((c) => c.text).join(" ");
  const vprompt = `Does this ${dur.toFixed(0)}-second news transcript make complete sense on its own, without cutting off an important sentence or missing context? Transcript: "${segText}"\n\nReply ONLY "SAFE" or "UNCERTAIN".`;
  const verdict = await callGroq(vprompt, 5);
  const verify = verdict && /uncertain/i.test(verdict) ? "UNCERTAIN" : "SAFE";
  if (STRICT_VERIFY && verify === "UNCERTAIN") return { ok: false, reason: "verify_uncertain" };

  return { ok: true, start, end, headline, captions: clipCaps, verify };
}
