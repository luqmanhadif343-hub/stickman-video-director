#!/usr/bin/env node
// Free local narration with Kokoro TTS. Same input and output files as
// edge-tts-narrate.mjs: narration.wav, narration.m4a, words.json,
// captions.json and timings.json. Install once with kokoro-setup.mjs.
//
// Input JSON:
// {
//   "voice": "af_heart",      // see references/kokoro-voice.md
//   "lang": "en-us",          // optional espeak code; "ms" for Malay
//   "speed": 1,
//   "leadSec": 0.20,
//   "tailSec": 0.45,
//   "lines": [{ "shot": 1, "text": "Spoken phrase.", "caption": "Spoken phrase." }, ...]
// }
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {speechTimeline} from './b-speech-timing.mjs';
import {kokoroPython, modelPath, MODEL_FILES} from './kokoro-runtime.mjs';

const args = process.argv.slice(2);
const [specPath, outDir] = args.filter(a => !a.startsWith('--'));
if (!specPath || !outDir) {
  console.error('Usage: node kokoro-narrate.mjs <script.json> <output_dir> [--realign]');
  process.exit(1);
}

const spec = JSON.parse(fs.readFileSync(specPath, 'utf8'));
const voice = spec.voice || 'af_heart';
// The first letter of a Kokoro voice name is its native language.
const LANGS = {a: 'en-us', b: 'en-gb', e: 'es', f: 'fr-fr', h: 'hi', i: 'it', j: 'ja', p: 'pt-br', z: 'cmn'};
const lang = spec.lang || LANGS[voice[0]] || 'en-us';
const speed = spec.speed ?? 1;
const leadSec = spec.leadSec ?? 0.20;
const tailSec = spec.tailSec ?? 0.45;
const lines = Array.isArray(spec.lines) ? spec.lines : [];
if (!lines.length || lines.some(l => !String(l.text || '').trim())) throw new Error('script.json must contain a non-empty lines array, each line with text');

const audioDir = path.join(outDir, 'tts_lines');
fs.mkdirSync(audioDir, {recursive: true});
const narrationWav = path.join(outDir, 'narration.wav');
const narrationM4a = path.join(outDir, 'narration.m4a');
const wordPath = path.join(outDir, 'words.json');

const duration = file => parseFloat(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', file], {encoding: 'utf8'}).trim());

if (!args.includes('--realign')) {
  for (const {name} of MODEL_FILES) if (!fs.existsSync(modelPath(name))) throw new Error(`Missing ${modelPath(name)}. Run: node scripts/kokoro-setup.mjs`);
  const rawWav = path.join(audioDir, 'continuous_raw.wav');
  const rawBounds = path.join(audioDir, 'continuous_bounds.json');
  const request = path.join(audioDir, 'kokoro_request.json');
  fs.writeFileSync(request, JSON.stringify({
    model: modelPath(MODEL_FILES[0].name), voices: modelPath(MODEL_FILES[1].name), voice, lang, speed, leadSec, tailSec,
    sentencePause: spec.sentencePause ?? 0.25, clausePause: spec.clausePause ?? 0.1,
    lines: lines.map(l => ({text: String(l.text).trim(), phonemes: l.phonemes})), outWav: rawWav, outBounds: rawBounds,
  }, null, 2));
  execFileSync(kokoroPython(), [fileURLToPath(new URL('./kokoro_synth.py', import.meta.url)), request], {stdio: 'inherit'});

  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', rawWav, '-ar', '48000', '-ac', '1', '-c:a', 'pcm_s16le', narrationWav]);
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', narrationWav, '-c:a', 'aac', '-b:a', '192k', narrationM4a]);
  const total = duration(narrationWav);
  const words = JSON.parse(fs.readFileSync(rawBounds, 'utf8')).map(({word, offsetSec, durSec}, index) => ({
    index, word, start: Math.min(total, offsetSec), end: Math.min(total, offsetSec + durSec),
  }));
  fs.writeFileSync(wordPath, JSON.stringify(words, null, 2) + '\n');
}

const totalDur = duration(narrationWav);
const words = JSON.parse(fs.readFileSync(wordPath, 'utf8'));
const result = {voice, lang, speed, leadSec, tailSec, ...speechTimeline(lines, words, totalDur)};
const {captions, shots} = result;
fs.writeFileSync(path.join(outDir, 'timings.json'), JSON.stringify(result, null, 2) + '\n');
fs.writeFileSync(path.join(outDir, 'captions.json'), JSON.stringify(captions.map(({start, end, text}) => ({start, end, text})), null, 2) + '\n');

console.log(JSON.stringify({narrationWav, narrationM4a, duration: totalDur, wordCount: words.length, captionCount: captions.length, shotCount: shots.length}));
