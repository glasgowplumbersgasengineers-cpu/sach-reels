"""Offline narration for story reels with Kokoro-82M (Apache-2.0).

Usage: python -I tts_kokoro.py <segments.json> <out_dir> [voice]
segments.json: {"hook": "text", "head": "text", ...}
Writes <out_dir>/vo_<key>.wav and prints {"key": seconds, ...} as JSON.
"""
import json
import os
import sys
import warnings

warnings.filterwarnings("ignore")
import numpy as np
import soundfile as sf
from kokoro import KPipeline

SAMPLE_RATE = 24000


def main() -> None:
    segments = json.load(open(sys.argv[1], encoding="utf-8"))
    out_dir = sys.argv[2]
    voice = sys.argv[3] if len(sys.argv) > 3 else "bm_george"
    os.makedirs(out_dir, exist_ok=True)
    pipeline = KPipeline(lang_code="b" if voice.startswith("b") else "a", repo_id="hexgrad/Kokoro-82M")
    durations = {}
    for key, text in segments.items():
        chunks = [audio for _, _, audio in pipeline(text, voice=voice, speed=1.05)]
        audio = np.concatenate(chunks) if chunks else np.zeros(SAMPLE_RATE // 2, dtype=np.float32)
        sf.write(os.path.join(out_dir, f"vo_{key}.wav"), audio, SAMPLE_RATE)
        durations[key] = round(len(audio) / SAMPLE_RATE, 2)
    print(json.dumps(durations))


if __name__ == "__main__":
    main()
