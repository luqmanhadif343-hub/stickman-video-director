import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {MODEL_FILES, modelPath} from '../scripts/kokoro-runtime.mjs';

const installed = MODEL_FILES.every(f => fs.existsSync(modelPath(f.name)));
const script = fileURLToPath(new URL('../scripts/kokoro-narrate.mjs', import.meta.url));

test('Kokoro narration writes aligned captions and realigns without resynthesis', {skip: !installed && 'run scripts/kokoro-setup.mjs first'}, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kokoro-'));
  try {
    const spec = path.join(dir, 'script.json'), out = path.join(dir, 'out');
    const lines = [{shot: 1, text: 'In 2026, one of the cats'}, {shot: 2, text: 'ate 3 of the fish.'}];
    fs.writeFileSync(spec, JSON.stringify({lines}));
    execFileSync(process.execPath, [script, spec, out]);
    const read = name => JSON.parse(fs.readFileSync(path.join(out, name), 'utf8'));
    assert.deepEqual(read('captions.json').map(c => c.text), lines.map(l => l.text));
    const words = read('words.json');
    assert.equal(words.length, 11);
    assert.ok(words.every((w, i) => w.end > w.start && (!i || w.start >= words[i - 1].end - 1e-6)));
    const audio = fs.statSync(path.join(out, 'narration.wav')).mtimeMs;
    execFileSync(process.execPath, [script, spec, out, '--realign']);
    assert.equal(fs.statSync(path.join(out, 'narration.wav')).mtimeMs, audio);
  } finally {
    fs.rmSync(dir, {recursive: true, force: true});
  }
});
