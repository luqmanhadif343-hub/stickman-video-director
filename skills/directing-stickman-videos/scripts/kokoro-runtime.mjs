// Where the local Kokoro model and its Python environment live.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const KOKORO_HOME = process.env.KOKORO_HOME || path.join(os.homedir(), '.cache', 'kokoro');
const RELEASE = 'https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.1/';
export const MODEL_FILES = [
  {name: 'kokoro-v1.0.onnx', url: RELEASE + 'kokoro-v1.0.onnx'},
  {name: 'voices-v1.0.bin', url: RELEASE + 'voices-v1.0.bin'},
];
export const modelPath = name => path.join(KOKORO_HOME, name);
export const venvPython = () => path.join(KOKORO_HOME, 'venv', ...(process.platform === 'win32' ? ['Scripts', 'python.exe'] : ['bin', 'python']));
export const systemPython = () => process.platform === 'win32' ? 'python' : 'python3';
export const kokoroPython = () => process.env.KOKORO_PYTHON || (fs.existsSync(venvPython()) ? venvPython() : systemPython());
