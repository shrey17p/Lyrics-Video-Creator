import { LyricLine } from '../types';
import { distributeWordsEvenly, parseLRC, splitPlainLyrics } from './lyricsParser';

export interface LrclibResult {
  id: number;
  trackName: string;
  artistName: string;
  albumName?: string;
  duration?: number;
  syncedLyrics?: string;
  plainLyrics?: string;
}

export async function searchSyncedLyrics(query: string): Promise<LrclibResult[]> {
  const q = query.trim();
  if (!q) return [];
  const res = await fetch(`https://lrclib.net/api/search?q=${encodeURIComponent(q)}`);
  if (!res.ok) throw new Error(`Lyrics lookup failed (HTTP ${res.status})`);
  const data = (await res.json()) as LrclibResult[];
  return (data || []).filter((item) => item.syncedLyrics || item.plainLyrics).slice(0, 6);
}

export function lrclibItemToLyrics(item: LrclibResult): LyricLine[] {
  if (item.syncedLyrics) {
    const parsed = parseLRC(item.syncedLyrics);
    if (parsed.length > 0) return parsed;
  }
  if (item.plainLyrics) {
    return splitPlainLyrics(item.plainLyrics);
  }
  return [];
}

async function decodeTo16kMono(audioUrl: string): Promise<Float32Array> {
  const resp = await fetch(audioUrl);
  const arrBuf = await resp.arrayBuffer();
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();
  const decoded = await ctx.decodeAudioData(arrBuf);
  await ctx.close();

  const targetRate = 16000;
  const targetLen = Math.ceil(decoded.duration * targetRate);
  const offCtx = new OfflineAudioContext(1, targetLen, targetRate);
  const src = offCtx.createBufferSource();
  src.buffer = decoded;
  src.connect(offCtx.destination);
  src.start(0);
  const resampled = await offCtx.startRendering();
  return resampled.getChannelData(0);
}

// Cache loaded Whisper pipeline per model in browser memory
const pipelineCache = new Map<string, unknown>();

export async function transcribeAudioInBrowser(
  audioUrl: string,
  modelId: 'Xenova/whisper-tiny' | 'Xenova/whisper-base',
  onStatus: (msg: string, percent?: number) => void
): Promise<LyricLine[]> {
  onStatus('Decoding & resampling audio to 16kHz...', 5);
  const audio16k = await decodeTo16kMono(audioUrl);

  const { pipeline, env } = await import('@huggingface/transformers');
  env.allowLocalModels = false;

  let transcriber = pipelineCache.get(modelId) as
    | ((
        audio: Float32Array,
        opts: { chunk_length_s: number; stride_length_s: number; return_timestamps: boolean }
      ) => Promise<{
        text?: string;
        chunks?: { timestamp: [number, number | null]; text: string }[];
      }>)
    | undefined;

  if (!transcriber) {
    onStatus(`Downloading local AI model (${modelId.replace('Xenova/', '')}, cached after 1st run)...`, 15);
    transcriber = (await pipeline('automatic-speech-recognition', modelId, {
      dtype: 'q8',
      progress_callback: (info: { status?: string; progress?: number; file?: string }) => {
        if (info.status === 'progress' && typeof info.progress === 'number') {
          onStatus(`Loading ${info.file || 'model'}... ${Math.round(info.progress)}%`, 15 + Math.round(info.progress * 0.45));
        }
      },
    })) as typeof transcriber;
    pipelineCache.set(modelId, transcriber);
  }

  onStatus('Transcribing vocals & generating timestamps...', 70);
  const result = await transcriber!(audio16k, {
    chunk_length_s: 30,
    stride_length_s: 5,
    return_timestamps: true,
  });

  const chunks = result.chunks || [];
  const lines: LyricLine[] = [];
  chunks.forEach((ch, idx) => {
    const text = (ch.text || '').trim();
    if (!text) return;
    const start = Math.max(0, ch.timestamp?.[0] ?? idx * 3);
    const nextStart = chunks[idx + 1]?.timestamp?.[0];
    const end = Math.max(start + 0.5, ch.timestamp?.[1] ?? nextStart ?? start + 3.5);
    const line: LyricLine = {
      id: `ai-${Date.now()}-${idx}`,
      text,
      startTime: Number(start.toFixed(2)),
      endTime: Number(end.toFixed(2)),
    };
    line.words = distributeWordsEvenly(line);
    lines.push(line);
  });

  if (lines.length === 0 && result.text) {
    return splitPlainLyrics(result.text);
  }

  onStatus(`Done! Extracted ${lines.length} timestamped lines.`, 100);
  return lines;
}
