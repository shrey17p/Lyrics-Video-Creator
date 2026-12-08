import { LyricLine, WordTiming } from '../types';

function makeId() {
  return Math.random().toString(36).slice(2, 10);
}

export function distributeWordsEvenly(line: LyricLine): WordTiming[] {
  const rawWords = line.text.trim().split(/\s+/).filter(Boolean);
  if (rawWords.length === 0) return [];
  const duration = Math.max(0.2, line.endTime - line.startTime);
  const step = duration / rawWords.length;
  return rawWords.map((w, idx) => ({
    id: makeId(),
    text: w,
    startTime: Number((line.startTime + idx * step).toFixed(3)),
    endTime: Number((line.startTime + (idx + 1) * step).toFixed(3)),
  }));
}

function parseLrcTimestamp(tag: string): number {
  const m = tag.match(/(\d+):(\d+)(?:[.:](\d+))?/);
  if (!m) return 0;
  const min = parseInt(m[1], 10);
  const sec = parseInt(m[2], 10);
  const msRaw = m[3] || '0';
  const frac = parseInt(msRaw, 10) / Math.pow(10, msRaw.length);
  return min * 60 + sec + frac;
}

export function parseLRC(content: string): LyricLine[] {
  const rows = content.split(/\r?\n/);
  const entries: { time: number; text: string; words?: WordTiming[] }[] = [];

  for (const row of rows) {
    const timeTags = [...row.matchAll(/\[(\d+:\d+(?:[.:]\d+)?)\]/g)];
    if (timeTags.length === 0) continue;
    const rawText = row.replace(/\[(\d+:\d+(?:[.:]\d+)?)\]/g, '').trim();
    if (!rawText) continue;

    // Check for enhanced LRC word-level tags: <mm:ss.xx>word
    const wordMatches = [...rawText.matchAll(/<(\d+:\d+(?:[.:]\d+)?)>([^<]+)/g)];
    let cleanText = rawText;
    let parsedWords: WordTiming[] | undefined;

    if (wordMatches.length > 0) {
      cleanText = wordMatches.map((m) => m[2].trim()).join(' ');
      parsedWords = wordMatches.map((m, idx) => {
        const start = parseLrcTimestamp(m[1]);
        const nextStart = wordMatches[idx + 1] ? parseLrcTimestamp(wordMatches[idx + 1][1]) : start + 0.45;
        return {
          id: makeId(),
          text: m[2].trim(),
          startTime: start,
          endTime: Math.max(start + 0.1, nextStart),
        };
      });
    }

    for (const tag of timeTags) {
      entries.push({
        time: parseLrcTimestamp(tag[1]),
        text: cleanText,
        words: parsedWords,
      });
    }
  }

  entries.sort((a, b) => a.time - b.time);

  return entries.map((entry, idx) => {
    const nextTime = entries[idx + 1]?.time;
    const endTime = nextTime && nextTime > entry.time ? Math.min(nextTime, entry.time + 8) : entry.time + 4;
    const line: LyricLine = {
      id: makeId(),
      text: entry.text,
      startTime: Number(entry.time.toFixed(3)),
      endTime: Number(endTime.toFixed(3)),
      words: entry.words,
    };
    if (!line.words) {
      line.words = distributeWordsEvenly(line);
    }
    return line;
  });
}

function parseSrtTimestamp(ts: string): number {
  const m = ts.trim().match(/(\d+):(\d+):(\d+)[,.](\d+)/);
  if (!m) return 0;
  return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(m[4].padEnd(3, '0')) / 1000;
}

export function parseSRT(content: string): LyricLine[] {
  const blocks = content.trim().split(/\r?\n\r?\n+/);
  const lines: LyricLine[] = [];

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

    const startTime = parseSrtTimestamp(startStr);
    const endTime = Math.max(startTime + 0.25, parseSrtTimestamp(endStr));
    const line: LyricLine = {
      id: makeId(),
      text,
      startTime: Number(startTime.toFixed(3)),
      endTime: Number(endTime.toFixed(3)),
    };
    line.words = distributeWordsEvenly(line);
    lines.push(line);
  }

  return lines.sort((a, b) => a.startTime - b.startTime);
}

function parseAssTimestamp(ts: string): number {
  const m = ts.trim().match(/(\d+):(\d+):(\d+)\.(\d+)/);
  if (!m) return 0;
  const cs = m[4].padEnd(2, '0').slice(0, 2);
  return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(cs) / 100;
}

export function parseASS(content: string): LyricLine[] {
  const rows = content.split(/\r?\n/);
  const lines: LyricLine[] = [];

  for (const row of rows) {
    if (!row.startsWith('Dialogue:')) continue;
    const parts = row.slice('Dialogue:'.length).split(',');
    if (parts.length < 10) continue;
    const startTime = parseAssTimestamp(parts[1]);
    const endTime = Math.max(startTime + 0.25, parseAssTimestamp(parts[2]));
    const rawText = parts.slice(9).join(',').replace(/\\N/g, ' ').trim();

    // Support \k / \kf / \ko karaoke tags
    const kMatches = [...rawText.matchAll(/\{\\[kK][fo]?(\d+)\}([^{]*)/g)];
    let words: WordTiming[] | undefined;
    let cleanText = rawText.replace(/\{[^}]*\}/g, '').trim();

    if (kMatches.length > 0) {
      let cursor = startTime;
      words = [];
      for (const km of kMatches) {
        const dur = parseInt(km[1], 10) / 100;
        const wText = km[2].trim();
        if (wText) {
          words.push({
            id: makeId(),
            text: wText,
            startTime: Number(cursor.toFixed(3)),
            endTime: Number((cursor + Math.max(0.08, dur)).toFixed(3)),
          });
        }
        cursor += dur;
      }
      cleanText = words.map((w) => w.text).join(' ');
    }

    if (!cleanText) continue;
    const line: LyricLine = {
      id: makeId(),
      text: cleanText,
      startTime: Number(startTime.toFixed(3)),
      endTime: Number(endTime.toFixed(3)),
      words,
    };
    if (!line.words) {
      line.words = distributeWordsEvenly(line);
    }
    lines.push(line);
  }

  return lines.sort((a, b) => a.startTime - b.startTime);
}

export function parseAutoLyrics(content: string, filename?: string): LyricLine[] {
  const lower = (filename || '').toLowerCase();
  if (lower.endsWith('.lrc') || /\[\d+:\d+/.test(content)) {
    const parsed = parseLRC(content);
    if (parsed.length > 0) return parsed;
  }
  if (lower.endsWith('.srt') || content.includes('-->')) {
    const parsed = parseSRT(content);
    if (parsed.length > 0) return parsed;
  }
  if (lower.endsWith('.ass') || lower.endsWith('.ssa') || content.includes('Dialogue:')) {
    const parsed = parseASS(content);
    if (parsed.length > 0) return parsed;
  }
  return splitPlainLyrics(content);
}

export function splitPlainLyrics(content: string, defaultDuration = 3.5): LyricLine[] {
  const rows = content
    .split(/\r?\n/)
    .map((r) => r.trim())
    .filter(Boolean);

  return rows.map((text, idx) => {
    const startTime = Number((idx * defaultDuration).toFixed(2));
    const endTime = Number(((idx + 1) * defaultDuration).toFixed(2));
    const line: LyricLine = {
      id: makeId(),
      text,
      startTime,
      endTime,
    };
    line.words = distributeWordsEvenly(line);
    return line;
  });
}

export function formatTimecode(sec: number): string {
  const safe = Math.max(0, sec);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const ms = Math.floor((safe % 1) * 100);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(ms).padStart(2, '0')}`;
}
