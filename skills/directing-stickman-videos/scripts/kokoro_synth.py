"""Synthesize one continuous Kokoro narration track with word boundaries.

Called by kokoro-narrate.mjs: python kokoro_synth.py <request.json>
The request holds model, voices, voice, lang, speed, lines, outWav and outBounds.
Word boundaries use the same {word, offsetSec, durSec} shape as the Edge route.
"""
import difflib
import json
import sys
import unicodedata
import wave

import numpy as np
from kokoro_onnx import Kokoro
from kokoro_onnx.trim import trim

STRESS = "ˈˌ"


def sounds(phonemes):
    """Phoneme characters that carry sound, without spaces, punctuation or stress."""
    return [
        c for c in phonemes
        if c not in STRESS and (c.isalpha() or unicodedata.category(c).startswith("M"))
    ]


def word_bounds(words, word_phonemes, spoken):
    """Map each written word to the time span of its phonemes in the sentence audio.

    Each word is phonemized alone and aligned by character to the phonemes of the
    whole text, so merged words ("of the") and spoken-out numbers still line up.
    """
    source = [(c, i) for i, p in enumerate(word_phonemes) for c in sounds(p)]
    target = [t for t in spoken if sounds(t.phoneme)]
    matcher = difflib.SequenceMatcher(
        None, [c for c, _ in source], [t.phoneme for t in target], autojunk=False
    )
    spans = [None] * len(words)

    def add(word, at):
        start, end = target[at].start, target[at].end
        old = spans[word]
        spans[word] = (start, end) if old is None else (min(old[0], start), max(old[1], end))

    for tag, a, b, c, d in matcher.get_opcodes():
        if tag == "insert" or c == d:
            continue
        for k in range(a, b):
            first = c + (k - a) * (d - c) // (b - a)
            last = c + max((k - a + 1) * (d - c) // (b - a), first - c + 1)
            for at in range(first, min(last, d)):
                add(source[k][1], at)

    result, previous = [], 0.0
    for word, span in zip(words, spans):
        start, end = span if span else (previous, previous)
        start = max(start, previous)
        end = max(end, start)
        result.append({"word": word, "offsetSec": round(start, 4), "durSec": round(end - start, 4)})
        previous = end
    return result


def main():
    with open(sys.argv[1], encoding="utf-8") as handle:
        req = json.load(handle)
    kokoro = Kokoro(req["model"], req["voices"])
    if not kokoro.has_timings:
        sys.exit("This Kokoro model has no duration output. Run scripts/kokoro-setup.mjs for the v1.1 model files.")
    if req["voice"] not in kokoro.get_voices():
        sys.exit("Unknown Kokoro voice %s. Choose one of: %s" % (req["voice"], ", ".join(kokoro.get_voices())))

    def say(text):
        return kokoro.tokenizer.phonemize(text, req["lang"])

    words, word_phonemes, parts = [], [], []
    for line in req["lines"]:
        text = line["text"].split()
        words += text
        word_phonemes += [say(w) for w in text]
        # A line may carry its own IPA to fix a name or an unsupported language.
        parts.append(line.get("phonemes") or say(line["text"]))

    audio, rate, spoken = kokoro.create_timed(
        " ".join(parts), req["voice"], speed=req["speed"], lang=req["lang"],
        is_phonemes=True, sentence_pause=req["sentencePause"],
        clause_pause=req["clausePause"], continuous=True,
    )
    audio, (head, _) = trim(audio)
    shift = head / rate
    bounds = word_bounds(words, word_phonemes, spoken)
    for item in bounds:
        item["offsetSec"] = round(max(0.0, item["offsetSec"] - shift), 4)

    lead = np.zeros(int(req["leadSec"] * rate), dtype=audio.dtype)
    tail = np.zeros(int(req["tailSec"] * rate), dtype=audio.dtype)
    pcm = (np.clip(np.concatenate([lead, audio, tail]), -1, 1) * 32767).astype("<i2")
    with wave.open(req["outWav"], "wb") as out:
        out.setnchannels(1)
        out.setsampwidth(2)
        out.setframerate(rate)
        out.writeframes(pcm.tobytes())
    for item in bounds:
        item["offsetSec"] = round(item["offsetSec"] + req["leadSec"], 4)
    with open(req["outBounds"], "w", encoding="utf-8") as handle:
        json.dump(bounds, handle, ensure_ascii=False, indent=2)


if __name__ == "__main__":
    main()
