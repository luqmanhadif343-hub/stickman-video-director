#!/usr/bin/env node
// One-time install of the free local Kokoro voice: a private Python environment
// plus the model files (about 355 MB). Safe to run again; it skips what exists.
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {KOKORO_HOME, MODEL_FILES, modelPath, venvPython, systemPython} from './kokoro-runtime.mjs';

fs.mkdirSync(KOKORO_HOME, {recursive: true});
const run = (cmd, args) => execFileSync(cmd, args, {stdio: 'inherit'});

if (!fs.existsSync(venvPython())) run(process.env.KOKORO_PYTHON || systemPython(), ['-m', 'venv', path.join(KOKORO_HOME, 'venv')]);
run(venvPython(), ['-m', 'pip', 'install', '--quiet', 'kokoro-onnx==0.7.0']);

for (const {name, url} of MODEL_FILES) {
  const target = modelPath(name);
  if (fs.existsSync(target)) continue;
  console.log(`Downloading ${name}...`);
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Download failed (${response.status}) for ${url}`);
  // Write beside the target first so a broken download is never mistaken for a model.
  await pipeline(Readable.fromWeb(response.body), fs.createWriteStream(target + '.part'));
  fs.renameSync(target + '.part', target);
}
console.log(`Kokoro is ready in ${KOKORO_HOME}`);
