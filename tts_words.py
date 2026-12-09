"""Narration per scene with a start/end time for every word (for synced captions).

Usage: python tts_words.py <scenes.json> <out_dir> [voice]
scenes.json: [{"key": "s0", "text": "..."}]
Prints JSON: {"s0": {"file": "vo_s0.mp3", "duration": 3.4, "words": [{"w": "Eight", "s": 0.05, "e": 0.4}]}}
"""
import asyncio
import json
import os
import sys

import edge_tts

from tts_edge import normalize_speech, get_duration, build_foley


def align(text, boundaries, duration):
    words = text.split()
    counts = [len(normalize_speech(w).split()) if any(c.isalnum() for c in w) else 0 for w in words]
    out = []
    if boundaries and sum(counts) == len(boundaries):
        i = 0
        for w, n in zip(words, counts):
            if n == 0:
                if out:
                    out[-1]["w"] += " " + w
                continue
            seg = boundaries[i:i + n]
            i += n
            out.append({"w": w, "s": seg[0][0], "e": seg[-1][1]})
        return out
    # Fallback: spread words over the clip by length.
    total = sum(max(len(w), 2) for w in words) or 1
    t = 0.05
    span = max(duration - 0.15, 0.5)
    for w in words:
        d = span * max(len(w), 2) / total
        out.append({"w": w, "s": round(t, 3), "e": round(t + d, 3)})
        t += d
    return out


async def synth(scene, out_dir, voice):
    path = os.path.join(out_dir, f"vo_{scene['key']}.mp3")
    comm = edge_tts.Communicate(normalize_speech(scene["text"]), voice, rate="+22%", pitch="+2Hz", boundary="WordBoundary")
    audio = bytearray()
    bounds = []
    async for chunk in comm.stream():
        if chunk["type"] == "audio":
            audio.extend(chunk["data"])
        elif chunk["type"] == "WordBoundary":
            s = chunk["offset"] / 1e7
            bounds.append((round(s, 3), round(s + chunk["duration"] / 1e7, 3)))
    with open(path, "wb") as f:
        f.write(audio)
    dur = get_duration(path)
    return {"file": os.path.basename(path), "duration": dur, "words": align(scene["text"], bounds, dur)}


async def main():
    scenes = json.load(open(sys.argv[1], encoding="utf-8"))
    out_dir = sys.argv[2]
    voice = sys.argv[3] if len(sys.argv) > 3 else "en-IN-PrabhatNeural"
    os.makedirs(out_dir, exist_ok=True)
    build_foley(out_dir)
    result = {}
    # The free voice service sometimes drops a connection (more often from cloud IPs):
    # retry each scene with growing pauses instead of failing the whole reel.
    for sc in scenes:
        for attempt in range(6):
            try:
                result[sc["key"]] = await synth(sc, out_dir, voice)
                break
            except Exception as e:
                if attempt == 5:
                    raise
                wait = [3, 6, 12, 20, 30][attempt]
                print(f"voice retry {attempt + 1} for {sc['key']} in {wait}s: {str(e)[:120]}", file=sys.stderr)
                await asyncio.sleep(wait)
        await asyncio.sleep(0.4)
    print(json.dumps(result))


if __name__ == "__main__":
    asyncio.run(main())
