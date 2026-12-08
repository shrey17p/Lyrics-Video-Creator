import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { spawn, execSync } from 'child_process';
import https from 'https';
import ffmpegPath from 'ffmpeg-static';
import { PROJECTS_ROOT } from './projects.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const MODELS_DIR = path.resolve(__dirname, '..', 'models');

const WHISPER_MODELS = {
  tiny: {
    name: 'ggml-tiny.bin',
    size: '75 MB',
    url: 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-tiny.bin',
  },
  base: {
    name: 'ggml-base.bin',
    size: '142 MB',
    url: 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.bin',
  },
  small: {
    name: 'ggml-small.bin',
    size: '466 MB',
    url: 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-small.bin',
  },
  medium: {
    name: 'ggml-medium.bin',
    size: '1.5 GB',
    url: 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-medium.bin',
  },
};

function commandExists(cmd) {
  try {
    const check = process.platform === 'win32' ? `where ${cmd}` : `which ${cmd}`;
    execSync(check, { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

function findWhisperCppBinary() {
  const candidates = ['whisper-cli', 'whisper-cpp', 'whisper.cpp', 'main'];
  for (const c of candidates) {
    if (commandExists(c)) return c;
  }
  const localBin = path.resolve(__dirname, '..', 'bin', process.platform === 'win32' ? 'whisper-cli.exe' : 'whisper-cli');
  if (fs.existsSync(localBin)) return localBin;
  return null;
}

function findWhisperXBinary() {
  return commandExists('whisperx') ? 'whisperx' : null;
}

function downloadFile(url, dest, onProgress) {
  return new Promise((resolve, reject) => {
    const follow = (targetUrl) => {
      https
        .get(targetUrl, (res) => {
          if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
            return follow(res.headers.location);
          }
          if (res.statusCode !== 200) {
            return reject(new Error(`Download failed with status ${res.statusCode}`));
          }
          const total = parseInt(res.headers['content-length'] || '0', 10);
          let downloaded = 0;
          const file = fs.createWriteStream(dest);
          res.on('data', (chunk) => {
            downloaded += chunk.length;
            if (onProgress && total > 0) {
              onProgress(Math.round((downloaded / total) * 100));
            }
          });
          res.pipe(file);
          file.on('finish', () => file.close(resolve));
          file.on('error', (err) => {
            fs.unlink(dest, () => {});
            reject(err);
          });
        })
        .on('error', reject);
    };
    follow(url);
  });
}

function convertTo16kWav(inputPath, outputPath) {
  return new Promise((resolve, reject) => {
    const bin = ffmpegPath && fs.existsSync(ffmpegPath) ? ffmpegPath : 'ffmpeg';
    const proc = spawn(bin, ['-y', '-i', inputPath, '-ar', '16000', '-ac', '1', '-c:a', 'pcm_s16le', outputPath]);
    proc.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`FFmpeg WAV conversion exited with code ${code}`));
    });
    proc.on('error', reject);
  });
}

function parseSrtTime(ts) {
  const m = ts.trim().match(/(\d+):(\d+):(\d+)[,.](\d+)/);
  if (!m) return 0;
  return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(m[4].padEnd(3, '0')) / 1000;
}

function parseSrtContent(srt) {
  const blocks = srt.trim().split(/\r?\n\r?\n/);
  const lines = [];
  for (const block of blocks) {
    const rows = block.split(/\r?\n/);
    if (rows.length < 2) continue;
    const timeRow = rows.find((r) => r.includes('-->'));
    if (!timeRow) continue;
    const [startStr, endStr] = timeRow.split('-->');
    const textIdx = rows.indexOf(timeRow) + 1;
    const text = rows.slice(textIdx).join(' ').trim();
    if (!text) continue;
    lines.push({
      startTime: parseSrtTime(startStr),
      endTime: parseSrtTime(endStr),
      text,
    });
  }
  return lines;
}

export function setupTranscribeRoutes(app) {
  if (!fs.existsSync(MODELS_DIR)) {
    fs.mkdirSync(MODELS_DIR, { recursive: true });
  }

  app.get('/api/transcribe/status', (_req, res) => {
    const whisperCpp = findWhisperCppBinary();
    const whisperX = findWhisperXBinary();
    const models = Object.entries(WHISPER_MODELS).map(([key, info]) => {
      const filePath = path.join(MODELS_DIR, info.name);
      return {
        id: key,
        name: info.name,
        size: info.size,
        downloaded: fs.existsSync(filePath),
        path: filePath,
      };
    });

    res.json({
      whisperCppAvailable: Boolean(whisperCpp),
      whisperCppBinary: whisperCpp,
      whisperXAvailable: Boolean(whisperX),
      modelsDir: MODELS_DIR,
      models,
    });
  });

  app.post('/api/transcribe/download-model', async (req, res) => {
    const { modelId = 'base' } = req.body || {};
    const model = WHISPER_MODELS[modelId];
    if (!model) return res.status(400).json({ error: 'Unknown model size' });

    const dest = path.join(MODELS_DIR, model.name);
    if (fs.existsSync(dest)) {
      return res.json({ ok: true, alreadyExists: true, path: dest });
    }

    try {
      await downloadFile(model.url, dest);
      res.json({ ok: true, path: dest });
    } catch (err) {
      res.status(500).json({ error: `Failed to download model: ${err.message}` });
    }
  });

  app.post('/api/transcribe/run', async (req, res) => {
    const { projectId, audioFilename, modelId = 'base', useWhisperX = false, language = 'auto' } = req.body || {};
    if (!projectId || !audioFilename) {
      return res.status(400).json({ error: 'Missing projectId or audioFilename' });
    }

    const audioPath = path.join(PROJECTS_ROOT, projectId, 'media', audioFilename);
    if (!fs.existsSync(audioPath)) {
      return res.status(404).json({ error: 'Audio file not found locally' });
    }

    const tempDir = path.join(PROJECTS_ROOT, projectId, 'media');
    const wavPath = path.join(tempDir, `_transcribe_${Date.now()}.wav`);

    try {
      await convertTo16kWav(audioPath, wavPath);

      if (useWhisperX) {
        const wxBin = findWhisperXBinary();
        if (!wxBin) {
          return res.status(400).json({
            error: 'WhisperX CLI is not installed on this system. Disable WhisperX or install whisperx locally.',
          });
        }
        const outDir = path.join(tempDir, '_wx_out');
        fs.mkdirSync(outDir, { recursive: true });
        await new Promise((resolve, reject) => {
          const args = [wavPath, '--model', modelId, '--output_dir', outDir, '--output_format', 'json'];
          if (language !== 'auto') args.push('--language', language);
          const proc = spawn(wxBin, args);
          let errLog = '';
          proc.stderr.on('data', (d) => (errLog += d.toString()));
          proc.on('close', (code) => (code === 0 ? resolve() : reject(new Error(errLog || `WhisperX exited ${code}`))));
        });

        const baseName = path.basename(wavPath, '.wav');
        const jsonOut = path.join(outDir, `${baseName}.json`);
        const parsed = JSON.parse(fs.readFileSync(jsonOut, 'utf-8'));
        const lines = (parsed.segments || []).map((seg) => ({
          startTime: seg.start,
          endTime: seg.end,
          text: (seg.text || '').trim(),
          words: (seg.words || []).map((w) => ({
            text: w.word,
            startTime: w.start ?? seg.start,
            endTime: w.end ?? seg.end,
          })),
        }));
        return res.json({ lines, engine: 'whisperx' });
      }

      // Whisper.cpp local execution
      const wBin = findWhisperCppBinary();
      if (!wBin) {
        return res.status(400).json({
          error:
            'whisper-cli (whisper.cpp) was not found on PATH or in ./bin/. Install whisper.cpp locally or use Manual/LRC/SRT/ASS sync.',
        });
      }

      const modelInfo = WHISPER_MODELS[modelId] || WHISPER_MODELS.base;
      const modelPath = path.join(MODELS_DIR, modelInfo.name);
      if (!fs.existsSync(modelPath)) {
        return res.status(400).json({
          error: `Local model "${modelInfo.name}" is not downloaded yet. Click "Download Model" first.`,
        });
      }

      const outPrefix = path.join(tempDir, `_whisper_${Date.now()}`);
      await new Promise((resolve, reject) => {
        const args = ['-m', modelPath, '-f', wavPath, '-osrt', '-of', outPrefix];
        if (language !== 'auto') args.push('-l', language);
        const proc = spawn(wBin, args);
        let errLog = '';
        proc.stderr.on('data', (d) => (errLog += d.toString()));
        proc.on('close', (code) => (code === 0 ? resolve() : reject(new Error(errLog || `whisper.cpp exited ${code}`))));
      });

      const srtFile = `${outPrefix}.srt`;
      if (!fs.existsSync(srtFile)) {
        throw new Error('Transcription completed but SRT output was not generated.');
      }
      const srtContent = fs.readFileSync(srtFile, 'utf-8');
      const lines = parseSrtContent(srtContent);
      try {
        fs.unlinkSync(srtFile);
      } catch {}

      return res.json({ lines, engine: 'whisper.cpp' });
    } catch (err) {
      return res.status(500).json({ error: err.message });
    } finally {
      if (fs.existsSync(wavPath)) {
        try {
          fs.unlinkSync(wavPath);
        } catch {}
      }
    }
  });
}
