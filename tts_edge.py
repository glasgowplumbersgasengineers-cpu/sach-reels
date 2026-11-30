"""Documentary Neural TTS + Procedural Foley SFX for SACH story reels.

Uses Microsoft Edge Neural voice (en-GB-RyanNeural — crisp Economics Explained style)
with Pakistani/Arabic/Islamic pronunciation normalization, plus procedural numpy foley
(impact hit, transition whoosh, data tick).

Usage: python tts_edge.py <segments.json> <out_dir> [voice]
"""
import asyncio
import json
import os
import re
import subprocess
import sys
import edge_tts
import numpy as np
import soundfile as sf


PRONUNCIATION_MAP = [
    (r"\bRs\.?\s?(\d[\d,.]*)\s*(bn|billion|mn|million|trillion|crore|lakh)?\b",
     lambda m: f"{m.group(1)} {m.group(2) + ' ' if m.group(2) else ''}rupees"),
    (r"\$(\d[\d,.]*)\s*(bn|billion|mn|million|trillion)?\b",
     lambda m: f"{m.group(1)} {m.group(2) + ' ' if m.group(2) else ''}dollars"),
    (r"\bNEPRA\b", "Nepra"),
    (r"\bOGRA\b", "Ogra"),
    (r"\bNADRA\b", "Nadra"),
    (r"\bPEMRA\b", "Pemra"),
    (r"\bCPEC\b", "C-pec"),
    (r"\bSBP\b", "State Bank of Pakistan"),
    (r"\bFBR\b", "F B R"),
    (r"\bIMF\b", "I M F"),
    (r"\bISPR\b", "I S P R"),
    (r"\bPML-?N\b", "P M L N"),
    (r"\bPTI\b", "P T I"),
    (r"\bPPP\b", "P P P"),
    (r"\bSACHHH\b|\bSACH\b", "such"),
    (r"sachhh\.com(?:/app)?", "such dot com"),
    (r"\bIslamabad\b", "Islaam-a-baad"),
    (r"\bMakkah\b", "Mak-kah"),
    (r"\bMadinah\b", "Ma-dee-nah"),
    (r"\bQuran\b", "Qur-aan"),
    (r"\bShariah?\b", "Sha-ree-ah"),
    (r"\bZakat\b", "Za-kaat"),
    (r"\bMasjid\b", "Mas-jid"),
    (r"\bRamadan\b", "Ra-ma-daan"),
    (r"\bEid\b", "Eed"),
    (r"\bTurkiye\b|\bTürkiye\b", "Turkey"),
]


def normalize_speech(text: str) -> str:
    t = str(text or "").strip()
    for pat, rep in PRONUNCIATION_MAP:
        t = re.sub(pat, rep, t, flags=re.IGNORECASE if pat.startswith(r"\b(?:Rs") else 0)
    return re.sub(r"\s+", " ", t).strip()


def get_duration(path: str) -> float:
    try:
        out = subprocess.check_output(
            [
                "ffprobe",
                "-v", "error",
                "-show_entries", "format=duration",
                "-of", "default=noprint_wrappers=1:nokey=1",
                path,
            ],
            stderr=subprocess.DEVNULL,
        ).decode().strip()
        return round(float(out), 2)
    except Exception:
        return 3.0


def build_foley(out_dir: str) -> None:
    """Synthesize clean broadcast foley WAVs (sub-hit, whoosh, data tick)."""
    sr = 44100

    # 1. Sub-bass impact hit (0.45s)
    t = np.linspace(0, 0.45, int(sr * 0.45), endpoint=False)
    freq = 110 * np.exp(-t * 9.0) + 38
    hit = np.sin(2 * np.pi * np.cumsum(freq) / sr) * np.exp(-t * 7.5) * 0.55
    sf.write(os.path.join(out_dir, "sfx_hit.wav"), hit.astype(np.float32), sr)

    # 2. Soft air whoosh (0.28s)
    t2 = np.linspace(0, 0.28, int(sr * 0.28), endpoint=False)
    rng = np.random.default_rng(42)
    noise = rng.normal(0, 1, len(t2))
    # Simple moving-average low-pass for warm air rush
    kernel = np.ones(18) / 18
    warm = np.convolve(noise, kernel, mode="same")
    env = np.sin(np.pi * t2 / 0.28) ** 1.6
    whoosh = warm * env * 0.35
    sf.write(os.path.join(out_dir, "sfx_whoosh.wav"), whoosh.astype(np.float32), sr)


async def synth_all(segments: dict, out_dir: str, voice: str) -> dict:
    os.makedirs(out_dir, exist_ok=True)
    build_foley(out_dir)
    durations = {}
    for key, text in segments.items():
        clean = normalize_speech(text)
        if not clean:
            durations[key] = 2.0
            continue
        out_path = os.path.join(out_dir, f"vo_{key}.mp3")
        comm = edge_tts.Communicate(clean, voice, rate="+3%")
        await comm.save(out_path)
        durations[key] = get_duration(out_path)
    return durations


def main() -> None:
    segments = json.load(open(sys.argv[1], encoding="utf-8"))
    out_dir = sys.argv[2]
    voice = sys.argv[3] if len(sys.argv) > 3 else "en-IN-PrabhatNeural"
    durations = asyncio.run(synth_all(segments, out_dir, voice))
    print(json.dumps(durations))


if __name__ == "__main__":
    main()
