"""Narration for a whole reel in ONE continuous take, cut into per-scene clips,
with a start/end time for every word (for synced captions).

One take means the voice keeps natural rhythm and intonation across sentences
instead of restarting cold on every line.

Usage: python tts_words.py <scenes.json> <out_dir> [voice]
scenes.json: [{"key": "s0", "text": "..."}]
Prints JSON: {"s0": {"file": "vo_s0.mp3", "duration": 3.4, "words": [{"w": "Eight", "s": 0.05, "e": 0.4}]}}
"""
import asyncio
import json
import os
import subprocess
import sys

import edge_tts

from tts_edge import normalize_speech, get_duration, build_foley

# Chosen by ear. Regional accents were tried and turned down; names are fixed in tts_edge.py.
VOICE = "en-US-AndrewMultilingualNeural"
RATE = os.environ.get("REEL_VOICE_RATE", "+8%")


def word_counts(text):
    words = text.split()
    return words, [len(normalize_speech(w).split()) if any(c.isalnum() for c in w) else 0 for w in words]


def align(text, boundaries, duration):
    words, counts = word_counts(text)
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
            out.append({"w": w, "s": round(max(seg[0][0], 0), 3), "e": round(seg[-1][1], 3)})
        return out
    total = sum(max(len(w), 2) for w in words) or 1
    t = 0.05
    span = max(duration - 0.15, 0.5)
    for w in words:
        d = span * max(len(w), 2) / total
        out.append({"w": w, "s": round(t, 3), "e": round(t + d, 3)})
        t += d
    return out


async def speak(text, voice, path):
    comm = edge_tts.Communicate(text, voice, rate=RATE, boundary="WordBoundary")
    audio, bounds = bytearray(), []
    async for chunk in comm.stream():
        if chunk["type"] == "audio":
            audio.extend(chunk["data"])
        elif chunk["type"] == "WordBoundary":
            s = chunk["offset"] / 1e7
            bounds.append((round(s, 3), round(s + chunk["duration"] / 1e7, 3), chunk.get("text", "")))
    with open(path, "wb") as f:
        f.write(audio)
    return bounds


def cut(src, start, end, dst):
    subprocess.run(
        ["ffmpeg", "-y", "-v", "error", "-i", src, "-ss", f"{start:.3f}", "-to", f"{end:.3f}",
         "-c:a", "libmp3lame", "-b:a", "192k", dst],
        check=True,
    )


def locate(full, bounds):
    """Character position in `full` of every spoken word (robust to the voice
    merging or splitting words, e.g. '2026' or 'pro-government')."""
    low, cur, pos = full.lower(), 0, []
    for _, _, t in bounds:
        t = (t or "").lower().strip()
        i = low.find(t, cur) if t else -1
        if i < 0 or i - cur > 60:
            i = cur
        else:
            cur = i + len(t)
        pos.append(i)
    return pos


def caption_words(text, norm, norm_start, local):
    """Timing for each original word from the spoken words in its scene.
    local: [(s, e, char_pos_in_full)] already shifted to the clip's clock."""
    out, cur, low = [], 0, norm.lower()
    words = text.split()
    starts = []
    for w in words:
        n = normalize_speech(w).lower().split()
        key = n[0] if n else w.lower()
        i = low.find(key, cur)
        if i < 0:
            i = cur
        else:
            cur = i + len(key)
        starts.append(norm_start + i)
    for k, w in enumerate(words):
        a = starts[k]
        b = starts[k + 1] if k + 1 < len(words) else float("inf")
        hit = [(s, e) for s, e, p in local if a <= p < b]
        if hit:
            out.append({"w": w, "s": round(max(hit[0][0], 0), 3), "e": round(hit[-1][1], 3)})
        elif out:
            out[-1]["w"] += " " + w
        else:
            s0 = local[0][0] if local else 0.05
            out.append({"w": w, "s": round(max(s0, 0), 3), "e": round(s0 + 0.2, 3)})
    return out


async def one_take(scenes, out_dir, voice):
    full_path = os.path.join(out_dir, "vo_full.mp3")
    norms = [normalize_speech(s["text"]) for s in scenes]
    full = " ".join(norms)
    spans, c = [], 0
    for n in norms:
        spans.append((c, c + len(n)))
        c += len(n) + 1
    bounds = await speak(full, voice, full_path)
    if not bounds:
        raise ValueError("no word boundaries")
    pos = locate(full, bounds)
    owner = []
    for p in pos:
        k = next((j for j, (a, b) in enumerate(spans) if a <= p < b + 1), len(spans) - 1)
        owner.append(max(k, owner[-1] if owner else 0))  # never go backwards
    groups = [[i for i, o in enumerate(owner) if o == j] for j in range(len(scenes))]
    if any(not g for g in groups):
        raise ValueError(f"a scene got no spoken words ({[len(g) for g in groups]})")
    dur = get_duration(full_path)
    result = {}
    for j, sc in enumerate(scenes):
        first, last = groups[j][0], groups[j][-1]
        # Cut in the pause between sentences; this voice pauses long, so keep only a short breath.
        a = 0.0 if j == 0 else max((bounds[first - 1][1] + bounds[first][0]) / 2, bounds[first][0] - 0.12)
        b = dur if j == len(scenes) - 1 else min((bounds[last][1] + bounds[last + 1][0]) / 2, bounds[last][1] + 0.22)
        name = f"vo_{sc['key']}.mp3"
        cut(full_path, a, b, os.path.join(out_dir, name))
        local = [(bounds[i][0] - a, bounds[i][1] - a, pos[i]) for i in groups[j]]
        result[sc["key"]] = {
            "file": name,
            "duration": round(b - a, 3),
            "words": caption_words(sc["text"], norms[j], spans[j][0], local),
        }
    return result


async def per_scene(scenes, out_dir, voice):
    result = {}
    for sc in scenes:
        name = f"vo_{sc['key']}.mp3"
        path = os.path.join(out_dir, name)
        bounds = await speak(normalize_speech(sc["text"]), voice, path)
        dur = get_duration(path)
        result[sc["key"]] = {"file": name, "duration": dur, "words": align(sc["text"], [(s, e) for s, e, _ in bounds], dur)}
        await asyncio.sleep(1.0)
    return result


async def main():
    scenes = json.load(open(sys.argv[1], encoding="utf-8"))
    out_dir = sys.argv[2]
    voice = sys.argv[3] if len(sys.argv) > 3 else VOICE
    os.makedirs(out_dir, exist_ok=True)
    build_foley(out_dir)
    # The free voice service sometimes drops a connection (more often from cloud IPs).
    # After three tries use the same speaker's standard version, so a busy service costs no reel.
    for attempt in range(6):
        if attempt == 3 and voice == VOICE:
            voice = "en-US-AndrewNeural"
            print(f"using {voice}", file=sys.stderr)
        try:
            try:
                result = await one_take(scenes, out_dir, voice)
            except ValueError as e:
                print(f"one-take alignment failed ({e}); falling back to per-scene", file=sys.stderr)
                result = await per_scene(scenes, out_dir, voice)
            break
        except Exception as e:
            if attempt == 5:
                raise
            wait = [3, 6, 12, 20, 30][attempt]
            print(f"voice retry {attempt + 1} in {wait}s: {str(e)[:120]}", file=sys.stderr)
            await asyncio.sleep(wait)
    print(json.dumps(result))


if __name__ == "__main__":
    asyncio.run(main())
