import fs from 'fs';
import path from 'path';
import { spawn, execSync } from 'child_process';
import { fileURLToPath } from 'url';
import ffmpegPath from 'ffmpeg-static';
import { v4 as uuidv4 } from 'uuid';
import { PROJECTS_ROOT } from './projects.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function findYtDlpCommand() {
  const candidates = ['yt-dlp', 'yt-dlp.exe'];
  for (const c of candidates) {
    try {
      const check = process.platform === 'win32' ? `where ${c}` : `which ${c}`;
      execSync(check, { stdio: 'ignore' });
      return { bin: c, prefixArgs: [] };
    } catch {
      // continue
    }
  }
  const localBin = path.resolve(__dirname, '..', 'bin', process.platform === 'win32' ? 'yt-dlp.exe' : 'yt-dlp');
  if (fs.existsSync(localBin)) return { bin: localBin, prefixArgs: [] };

  // Fallback to Python module: python -m yt_dlp
  for (const py of ['python', 'python3', 'py']) {
    try {
      execSync(`${py} -m yt_dlp --version`, { stdio: 'ignore' });
      return { bin: py, prefixArgs: ['-m', 'yt_dlp'] };
    } catch {
      // continue
    }
  }
  return null;
}

function parseSrtTime(ts) {
  const m = ts.trim().match(/(\d+):(\d+):(\d+)[,.](\d+)/);
  if (!m) return 0;
  return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(m[4].padEnd(3, '0')) / 1000;
}

function parseSrtToLines(srt) {
  const blocks = srt.trim().split(/\r?\n\r?\n+/);
  const lines = [];
  for (const block of blocks) {
    const rows = block.split(/\r?\n/);
    const timeRow = rows.find((r) => r.includes('-->'));
    if (!timeRow) continue;
    const [startStr, endStr] = timeRow.split('-->');
    const textIdx = rows.indexOf(timeRow) + 1;
    const text = rows
      .slice(textIdx)
      .join(' ')
      .replace(/<[^>]+>/g, '')
      .trim();
    if (!text) continue;
    const startTime = parseSrtTime(startStr);
    const endTime = Math.max(startTime + 0.3, parseSrtTime(endStr));
    // Deduplicate identical consecutive lines often produced by auto-captions
    if (lines.length > 0 && lines[lines.length - 1].text === text) {
      lines[lines.length - 1].endTime = endTime;
      continue;
    }
    lines.push({
      id: uuidv4().slice(0, 8),
      startTime: Number(startTime.toFixed(2)),
      endTime: Number(endTime.toFixed(2)),
      text,
    });
  }
  return lines;
}

function normalizeSingleYouTubeUrl(rawUrl) {
  try {
    const u = new URL(rawUrl.trim());
    if (u.hostname.includes('youtu.be')) {
      const id = u.pathname.replace(/^\//, '').split('/')[0];
      if (id) return `https://www.youtube.com/watch?v=${id}`;
    }
    const v = u.searchParams.get('v');
    if (v) return `https://www.youtube.com/watch?v=${v}`;
  } catch {
    // keep raw
  }
  return rawUrl.trim();
}

export function setupYouTubeAndUrlRoutes(app) {
  // Fetch remote image URL locally to avoid browser canvas CORS issues
  app.post('/api/projects/:id/fetch-image-url', async (req, res) => {
    const { url } = req.body || {};
    if (!url || !/^https?:\/\//i.test(url)) {
      return res.status(400).json({ error: 'Please provide a valid http/https image URL.' });
    }
    try {
      const resp = await fetch(url);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const contentType = resp.headers.get('content-type') || 'image/jpeg';
      const ext = contentType.includes('png') ? 'png' : contentType.includes('webp') ? 'webp' : 'jpg';
      const mediaDir = path.join(PROJECTS_ROOT, req.params.id, 'media');
      fs.mkdirSync(mediaDir, { recursive: true });
      const filename = `${Date.now()}-banner.${ext}`;
      const dest = path.join(mediaDir, filename);
      const buf = Buffer.from(await resp.arrayBuffer());
      fs.writeFileSync(dest, buf);

      res.json({
        asset: {
          id: uuidv4().slice(0, 8),
          name: `banner.${ext}`,
          filename,
          size: buf.length,
          mimetype: contentType,
          url: `/projects-media/${req.params.id}/media/${filename}`,
        },
      });
    } catch (err) {
      res.status(500).json({ error: `Failed to fetch image URL: ${err.message}` });
    }
  });

  // Download YouTube audio + captions locally via yt-dlp
  app.post('/api/projects/:id/import-youtube', async (req, res) => {
    const { url } = req.body || {};
    if (!url || !/(youtube\.com|youtu\.be)/i.test(url)) {
      return res.status(400).json({ error: 'Please paste a valid YouTube link.' });
    }

    const ytCmd = findYtDlpCommand();
    if (!ytCmd) {
      return res.status(400).json({
        error:
          'yt-dlp is not installed on this computer. Install it via "winget install yt-dlp" or "pip install yt-dlp" (then restart npm run dev).',
      });
    }

    const cleanUrl = normalizeSingleYouTubeUrl(url);
    const mediaDir = path.join(PROJECTS_ROOT, req.params.id, 'media');
    fs.mkdirSync(mediaDir, { recursive: true });
    const stamp = Date.now();
    const outTemplate = path.join(mediaDir, `yt_${stamp}.%(ext)s`);

    const baseArgs = ['--no-playlist', '--no-check-certificates', '--js-runtimes', 'node'];
    if (ffmpegPath && fs.existsSync(ffmpegPath)) {
      baseArgs.push('--ffmpeg-location', path.dirname(ffmpegPath));
    }

    const audioArgs = [
      ...baseArgs,
      '-f',
      'bestaudio/best',
      '-x',
      '--audio-format',
      'mp3',
      '--print',
      'after_move:%(title)s',
      '-o',
      outTemplate,
      cleanUrl,
    ];

    const subArgs = [
      ...baseArgs,
      '--skip-download',
      '--write-subs',
      '--write-auto-subs',
      '--sub-langs',
      'en.*,en,hi.*',
      '--convert-subs',
      'srt',
      '-o',
      outTemplate,
      cleanUrl,
    ];

    try {
      const stdoutLines = [];
      let stderrLog = '';

      // Step 1: Download MP3 audio reliably
      await new Promise((resolve, reject) => {
        const proc = spawn(ytCmd.bin, [...ytCmd.prefixArgs, ...audioArgs]);
        proc.stdout.on('data', (d) => stdoutLines.push(d.toString().trim()));
        proc.stderr.on('data', (d) => (stderrLog += d.toString()));
        proc.on('close', (code) => {
          if (code === 0) resolve();
          else reject(new Error(stderrLog.slice(-400) || `yt-dlp exited with code ${code}`));
        });
        proc.on('error', reject);
      });

      const files = fs.readdirSync(mediaDir);
      const mp3File = files.find((f) => f.startsWith(`yt_${stamp}`) && f.endsWith('.mp3'));
      if (!mp3File) {
        return res.status(500).json({ error: 'Audio download completed, but MP3 file was not found.' });
      }

      // Step 2: Best-effort subtitle/caption download (do not fail if YouTube returns 429)
      try {
        await new Promise((resolve) => {
          const proc = spawn(ytCmd.bin, [...ytCmd.prefixArgs, ...subArgs]);
          proc.on('close', () => resolve());
          proc.on('error', () => resolve());
        });
      } catch {
        // ignore subtitle rate-limit
      }

      const filesAfterSubs = fs.readdirSync(mediaDir);
      const srtFile = filesAfterSubs.find((f) => f.startsWith(`yt_${stamp}`) && f.endsWith('.srt'));
      let lyrics = [];
      if (srtFile) {
        const srtContent = fs.readFileSync(path.join(mediaDir, srtFile), 'utf-8');
        lyrics = parseSrtToLines(srtContent);
      }

      const stat = fs.statSync(path.join(mediaDir, mp3File));
      const title = stdoutLines.filter(Boolean)[0] || 'YouTube Audio';

      res.json({
        title,
        audio: {
          id: uuidv4().slice(0, 8),
          name: `${title}.mp3`,
          filename: mp3File,
          size: stat.size,
          mimetype: 'audio/mpeg',
          url: `/projects-media/${req.params.id}/media/${mp3File}`,
        },
        lyrics,
      });
    } catch (err) {
      res.status(500).json({ error: `YouTube import failed: ${err.message}` });
    }
  });

  // Download a full video or short looping background clip from YouTube
  app.post('/api/projects/:id/import-youtube-bg', async (req, res) => {
    const { url, loopClip = true, startSec = 10, durationSec = 5, boomerang = true } = req.body || {};
    if (!url || !/(youtube\.com|youtu\.be)/i.test(url)) {
      return res.status(400).json({ error: 'Please paste a valid YouTube link.' });
    }

    const ytCmd = findYtDlpCommand();
    if (!ytCmd) {
      return res.status(400).json({
        error: 'yt-dlp is not installed on this computer.',
      });
    }

    const cleanUrl = normalizeSingleYouTubeUrl(url);
    const mediaDir = path.join(PROJECTS_ROOT, req.params.id, 'media');
    fs.mkdirSync(mediaDir, { recursive: true });
    const stamp = Date.now();
    const rawPath = path.join(mediaDir, `yt_bg_raw_${stamp}.mp4`);
    const outFilename = `bg_${loopClip ? 'loop' : 'full'}_${stamp}.mp4`;
    const outPath = path.join(mediaDir, outFilename);

    const safeStart = Math.max(0, Number(startSec) || 0);
    const safeDur = Math.max(2, Math.min(15, Number(durationSec) || 5));

    const dlArgs = [
      '--no-playlist',
      '--no-check-certificates',
      '--js-runtimes',
      'node',
      '-f',
      'bestvideo[height<=720][ext=mp4]/best[height<=720][ext=mp4]/best[height<=720]',
    ];
    if (loopClip) {
      dlArgs.push('--download-sections', `*${safeStart}-${safeStart + safeDur}`, '--force-keyframes-at-cuts');
    }
    dlArgs.push('-o', rawPath, cleanUrl);

    if (ffmpegPath && fs.existsSync(ffmpegPath)) {
      dlArgs.push('--ffmpeg-location', path.dirname(ffmpegPath));
    }

    try {
      let stderrLog = '';
      await new Promise((resolve, reject) => {
        const proc = spawn(ytCmd.bin, [...ytCmd.prefixArgs, ...dlArgs]);
        proc.stderr.on('data', (d) => (stderrLog += d.toString()));
        proc.on('close', (code) => {
          if (code === 0 && fs.existsSync(rawPath)) resolve();
          else reject(new Error(stderrLog.slice(-400) || `yt-dlp exited with code ${code}`));
        });
        proc.on('error', reject);
      });

      const ffBin = ffmpegPath && fs.existsSync(ffmpegPath) ? ffmpegPath : 'ffmpeg';
      const ffArgs = ['-y', '-i', rawPath, '-an'];
      if (loopClip && boomerang) {
        ffArgs.push(
          '-filter_complex',
          '[0:v]scale=1280:-2,fps=24,split[a][b];[b]reverse[r];[a][r]concat=n=2:v=1:a=0[v]',
          '-map',
          '[v]'
        );
      } else {
        ffArgs.push('-vf', 'scale=1280:-2,fps=24');
      }
      ffArgs.push('-c:v', 'libx264', '-preset', 'veryfast');
      if (loopClip) {
        ffArgs.push('-g', '1');
      }
      ffArgs.push('-pix_fmt', 'yuv420p', outPath);

      await new Promise((resolve, reject) => {
        const proc = spawn(ffBin, ffArgs);
        let ffErr = '';
        proc.stderr.on('data', (d) => (ffErr += d.toString()));
        proc.on('close', (code) => {
          if (code === 0 && fs.existsSync(outPath)) resolve();
          else reject(new Error(ffErr.slice(-300) || `FFmpeg exited ${code}`));
        });
        proc.on('error', reject);
      });

      try {
        fs.unlinkSync(rawPath);
      } catch {
        // ignore
      }

      const stat = fs.statSync(outPath);
      res.json({
        video: {
          id: uuidv4().slice(0, 8),
          name: loopClip ? `Loop Clip (${safeDur}s${boomerang ? ' Boomerang' : ''})` : 'Full YouTube BG Video',
          filename: outFilename,
          size: stat.size,
          mimetype: 'video/mp4',
          url: `/projects-media/${req.params.id}/media/${outFilename}`,
        },
      });
    } catch (err) {
      if (fs.existsSync(rawPath)) {
        try {
          fs.unlinkSync(rawPath);
        } catch {}
      }
      res.status(500).json({ error: `YouTube BG clip failed: ${err.message}` });
    }
  });
}
