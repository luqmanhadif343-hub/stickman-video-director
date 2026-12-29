# Kokoro narration (project voice)

This fork uses [Kokoro TTS](https://github.com/thewh1teagle/kokoro-onnx) for all voiceover and narration, in every style and mode. Use it instead of asking about TTS services or offering Edge TTS or OpenSpeaker. It runs on your own machine with no key and no per-use cost. Only an explicit user request changes the voice service.

## Install once

Needs Node 20+, Python 3.10+ and FFmpeg. From the skill folder:

```bash
node scripts/kokoro-setup.mjs
```

This creates a private Python environment and downloads the model (about 355 MB) into `~/.cache/kokoro`. Set `KOKORO_HOME` to store it elsewhere, or `KOKORO_PYTHON` to choose the Python.

## Narrate

```bash
node scripts/kokoro-narrate.mjs script.json out/
```

```json
{
  "voice": "af_heart",
  "speed": 1,
  "lines": [{"shot": 1, "text": "Meet Sam.", "caption": "Meet Sam."}]
}
```

It writes `narration.wav`, `narration.m4a`, `words.json`, `captions.json` and `timings.json`, the same files as the Edge script. Add `--realign` to rebuild captions from the accepted recording after changing caption breaks.

## Voices and languages

The first letter is the language and the second is female or male: `af_heart` (default), `af_bella`, `am_michael`, `am_fenrir`, `am_puck`, `bf_emma`, `bm_george`. An unknown name prints the full list.

Kokoro has native voices for American and British English, Spanish, French, Hindi, Italian, Brazilian Portuguese, Japanese and Mandarin. Japanese and Mandarin are weak through this route.

**Malay** has no Kokoro voice. Set `"lang": "ms"` and pick any voice: eSpeak supplies the Malay sounds and the voice reads them, so expect a foreign accent. Listen to a sample before producing the film.

To fix one name or word, give its line a `phonemes` string in IPA. It replaces that whole line's pronunciation.

## B4

B4 normally locks Brian. Record the override in `project.json`: `"name": "Kokoro af_heart", "id": "af_heart", "user_override": "Project rule: all narration uses Kokoro"` under `voice`.
