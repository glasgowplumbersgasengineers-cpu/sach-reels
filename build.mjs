// build.mjs — for each downloaded raw candidate: transcribe -> editorial gate -> select segment
// -> verify -> ffmpeg cut. Produces clips/<id>.mp4 + clips/<id>.clip.json (consumed by render.mjs).
import fs from "fs";
import path from "path";
import { RAW_DIR, CLIPS_DIR } from "./config.mjs";
import { getTranscript } from "./lib/transcript.mjs";
import { editorialGate } from "./lib/gate.mjs";
import { selectSegment } from "./lib/select.mjs";
import { cutClip } from "./lib/ffmpeg.mjs";

const metas = fs.readdirSync(RAW_DIR).filter((f) => f.endsWith(".meta.json"));
console.log(`Found ${metas.length} raw candidate(s).`);

for (const mf of metas) {
  const meta = JSON.parse(fs.readFileSync(path.join(RAW_DIR, mf), "utf8"));
  const id = meta.id;
  const clipJson = path.join(CLIPS_DIR, `${id}.clip.json`);
  const mp4 = path.join(RAW_DIR, `${id}.mp4`);
  if (fs.existsSync(clipJson)) { console.log(`= ${id} already built`); continue; }
  if (!fs.existsSync(mp4)) { console.log(`x ${id} missing mp4`); continue; }

  console.log(`\n>> ${meta.channel}: ${meta.title}`);
  try {
    const caps = await getTranscript(id);
    console.log(`   transcript: ${caps.length} segments`);
    const fullText = caps.map((c) => c.text).join(" ");

    const gate = await editorialGate({ title: meta.title, transcript: fullText });
    if (!gate.pass) { console.log(`   DROP (gate: ${gate.reason})`); continue; }

    const sel = await selectSegment(caps, meta.title);
    if (!sel.ok) { console.log(`   DROP (select: ${sel.reason})`); continue; }

    const clipMp4 = path.join(CLIPS_DIR, `${id}.mp4`);
    await cutClip(mp4, sel.start, sel.end, clipMp4);

    const clip = {
      id,
      channel: meta.channel,
      source_title: meta.title,
      headline: sel.headline,
      duration: +(sel.end - sel.start).toFixed(2),
      clip_mp4: clipMp4,
      captions: sel.captions,
      verify: sel.verify,
      built: new Date().toISOString(),
    };
    fs.writeFileSync(clipJson, JSON.stringify(clip, null, 2));
    console.log(`   ✓ clip ${clip.duration}s — "${sel.headline}"`);
  } catch (e) {
    console.log(`   ERROR ${id}: ${e.message.split("\n")[0]}`);
  }
}
console.log("\nBuild done.");
