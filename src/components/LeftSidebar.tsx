import React, { useEffect, useState } from 'react';
import {
  Music,
  Image as ImageIcon,
  FileText,
  LayoutGrid,
  Palette,
  Sparkles,
  Upload,
  Keyboard,
  Cpu,
  Check,
  Trash2,
  Plus,
  Download,
  RefreshCw,
} from 'lucide-react';
import { LyricLine, ProjectData, TemplateCategory } from '../types';
import { VIDEO_TEMPLATES } from '../templates';
import {
  distributeWordsEvenly,
  formatTimecode,
  parseAutoLyrics,
  splitPlainLyrics,
} from '../utils/lyricsParser';

export type LeftTab = 'media' | 'lyrics' | 'templates' | 'backgrounds' | 'effects';

interface LeftSidebarProps {
  activeTab: LeftTab;
  onTabChange: (tab: LeftTab) => void;
  project: ProjectData;
  currentTime: number;
  isPlaying: boolean;
  onTogglePlay: () => void;
  onSeek: (t: number) => void;
  onUploadAudio: (file: File) => void;
  onUploadImages: (files: FileList) => void;
  onSetBackgroundImage: (id: string | null) => void;
  onSetAlbumCover: (id: string | null) => void;
  onSetLyrics: (lyrics: LyricLine[]) => void;
  onUpdateLyric: (id: string, patch: Partial<LyricLine>) => void;
  onSelectTemplate: (templateId: string) => void;
  onUpdateSettings: (patch: Partial<ProjectData['settings']>) => void;
  tapSyncActive: boolean;
  onToggleTapSync: (active: boolean) => void;
  tapSyncIndex: number;
  onSetTapSyncIndex: (idx: number) => void;
}

export const LeftSidebar: React.FC<LeftSidebarProps> = ({
  activeTab,
  onTabChange,
  project,
  currentTime,
  isPlaying,
  onTogglePlay,
  onSeek,
  onUploadAudio,
  onUploadImages,
  onSetBackgroundImage,
  onSetAlbumCover,
  onSetLyrics,
  onUpdateLyric,
  onSelectTemplate,
  onUpdateSettings,
  tapSyncActive,
  onToggleTapSync,
  tapSyncIndex,
  onSetTapSyncIndex,
}) => {
  const [lyricMode, setLyricMode] = useState<'import' | 'manual' | 'whisper'>('manual');
  const [rawPasteText, setRawPasteText] = useState('');
  const [templateCat, setTemplateCat] = useState<TemplateCategory | 'All'>('All');
  const [templateSearch, setTemplateSearch] = useState('');
  const [expandedWordId, setExpandedWordId] = useState<string | null>(null);

  // Optional Whisper.cpp local status
  const [whisperStatus, setWhisperStatus] = useState<{
    whisperCppAvailable: boolean;
    whisperXAvailable: boolean;
    models: { id: string; name: string; size: string; downloaded: boolean }[];
  } | null>(null);
  const [selectedModel, setSelectedModel] = useState('base');
  const [useWhisperX, setUseWhisperX] = useState(false);
  const [transcribeBusy, setTranscribeBusy] = useState(false);
  const [transcribeMsg, setTranscribeMsg] = useState<string | null>(null);

  const fetchWhisperStatus = async () => {
    try {
      const res = await fetch('/api/transcribe/status');
      if (res.ok) setWhisperStatus(await res.json());
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (activeTab === 'lyrics' && lyricMode === 'whisper') {
      fetchWhisperStatus();
    }
  }, [activeTab, lyricMode]);

  const handleImportTimedFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const parsed = parseAutoLyrics(text, file.name);
    onSetLyrics(parsed);
  };

  const handleSplitPlainText = () => {
    if (!rawPasteText.trim()) return;
    const lines = splitPlainLyrics(rawPasteText);
    onSetLyrics(lines);
    onSetTapSyncIndex(0);
  };

  const handleDownloadModel = async () => {
    setTranscribeBusy(true);
    setTranscribeMsg(`Downloading ${selectedModel} model locally...`);
    try {
      const res = await fetch('/api/transcribe/download-model', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ modelId: selectedModel }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Download failed');
      setTranscribeMsg(`Model ${selectedModel} ready locally!`);
      await fetchWhisperStatus();
    } catch (err) {
      setTranscribeMsg((err as Error).message);
    } finally {
      setTranscribeBusy(false);
    }
  };

  const handleRunTranscription = async () => {
    if (!project.audio) {
      setTranscribeMsg('Upload an MP3 or WAV audio file first.');
      return;
    }
    setTranscribeBusy(true);
    setTranscribeMsg('Running local transcription...');
    try {
      const res = await fetch('/api/transcribe/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectId: project.id,
          audioFilename: project.audio.filename,
          modelId: selectedModel,
          useWhisperX,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Transcription failed');
      const imported: LyricLine[] = (data.lines || []).map((ln: { startTime: number; endTime: number; text: string; words?: LyricLine['words'] }, i: number) => {
        const line: LyricLine = {
          id: `tr-${Date.now()}-${i}`,
          text: ln.text,
          startTime: ln.startTime,
          endTime: ln.endTime,
          words: ln.words,
        };
        if (!line.words) line.words = distributeWordsEvenly(line);
        return line;
      });
      onSetLyrics(imported);
      setTranscribeMsg(`Generated ${imported.length} lines via ${data.engine}. You can edit them below.`);
    } catch (err) {
      setTranscribeMsg((err as Error).message);
    } finally {
      setTranscribeBusy(false);
    }
  };

  const navItems: { id: LeftTab; label: string; icon: React.ReactNode }[] = [
    { id: 'media', label: 'Media', icon: <Music className="w-4 h-4" /> },
    { id: 'lyrics', label: 'Lyrics', icon: <FileText className="w-4 h-4" /> },
    { id: 'templates', label: 'Templates', icon: <LayoutGrid className="w-4 h-4" /> },
    { id: 'backgrounds', label: 'BG', icon: <Palette className="w-4 h-4" /> },
    { id: 'effects', label: 'Effects', icon: <Sparkles className="w-4 h-4" /> },
  ];

  const categories: (TemplateCategory | 'All')[] = [
    'All',
    'Featured Showcase',
    '3D Spatial & Animated',
    'Simple Visualizers',
    'Simple Lyrics',
    '2D Animated Lyrics',
    'Image-Based Videos',
  ];

  const filteredTemplates = VIDEO_TEMPLATES.filter((t) => {
    const matchCat = templateCat === 'All' || t.category === templateCat;
    const matchQ =
      !templateSearch.trim() ||
      t.name.toLowerCase().includes(templateSearch.toLowerCase()) ||
      t.description.toLowerCase().includes(templateSearch.toLowerCase());
    return matchCat && matchQ;
  });

  return (
    <div className="w-[340px] shrink-0 border-r border-zinc-800 bg-[#0d0f15] flex flex-col h-full">
      {/* Top Icon Tabs */}
      <div className="grid grid-cols-5 border-b border-zinc-800 bg-[#10121a]">
        {navItems.map((item) => (
          <button
            key={item.id}
            onClick={() => onTabChange(item.id)}
            className={`py-2.5 flex flex-col items-center gap-1 text-[11px] font-medium border-b-2 transition ${
              activeTab === item.id
                ? 'border-violet-500 text-violet-300 bg-violet-500/10'
                : 'border-transparent text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/40'
            }`}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        ))}
      </div>

      {/* Tab Content */}
      <div className="flex-1 overflow-y-auto p-3 space-y-4">
        {/* ── MEDIA TAB ── */}
        {activeTab === 'media' && (
          <div className="space-y-4">
            <div className="p-3 rounded-lg border border-zinc-800 bg-zinc-900/50 space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-zinc-200 uppercase tracking-wider">Audio Track (MP3 / WAV)</h3>
              </div>
              <label className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-md border border-dashed border-zinc-700 hover:border-violet-500 bg-zinc-950/60 cursor-pointer text-xs text-zinc-300 transition">
                <Upload className="w-4 h-4 text-violet-400" />
                <span>{project.audio ? 'Replace Audio File' : 'Upload MP3 or WAV'}</span>
                <input
                  type="file"
                  accept=".mp3,.wav,audio/mpeg,audio/wav"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) onUploadAudio(f);
                  }}
                />
              </label>
              {project.audio && (
                <div className="p-2 rounded bg-zinc-950 border border-zinc-800 flex items-center justify-between text-xs">
                  <div className="truncate pr-2">
                    <div className="text-zinc-200 font-medium truncate">{project.audio.name}</div>
                    <div className="text-zinc-500 text-[11px]">Duration: {formatTimecode(project.audioDuration)}</div>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-400 text-[10px] font-semibold">READY</span>
                </div>
              )}
            </div>

            <div className="p-3 rounded-lg border border-zinc-800 bg-zinc-900/50 space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-zinc-200 uppercase tracking-wider">Images & Album Art</h3>
                <span className="text-[11px] text-zinc-500">{project.images.length} files</span>
              </div>
              <label className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-md border border-dashed border-zinc-700 hover:border-emerald-500 bg-zinc-950/60 cursor-pointer text-xs text-zinc-300 transition">
                <ImageIcon className="w-4 h-4 text-emerald-400" />
                <span>Upload Multiple Images</span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files && e.target.files.length > 0) onUploadImages(e.target.files);
                  }}
                />
              </label>

              <div className="grid grid-cols-2 gap-2">
                {project.images.map((img) => {
                  const isBg = project.activeBackgroundImageId === img.id;
                  const isCover = project.albumCoverImageId === img.id;
                  return (
                    <div key={img.id} className="rounded border border-zinc-800 bg-zinc-950 overflow-hidden group">
                      <img src={img.url} alt={img.name} className="w-full h-20 object-cover" />
                      <div className="p-1.5 space-y-1">
                        <div className="text-[10px] text-zinc-300 truncate">{img.name}</div>
                        <div className="flex gap-1">
                          <button
                            onClick={() => onSetBackgroundImage(isBg ? null : img.id)}
                            className={`flex-1 py-0.5 rounded text-[10px] font-medium ${
                              isBg ? 'bg-violet-600 text-white' : 'bg-zinc-800 text-zinc-400 hover:text-white'
                            }`}
                          >
                            {isBg ? 'BG ✓' : 'Set BG'}
                          </button>
                          <button
                            onClick={() => onSetAlbumCover(isCover ? null : img.id)}
                            className={`flex-1 py-0.5 rounded text-[10px] font-medium ${
                              isCover ? 'bg-emerald-600 text-white' : 'bg-zinc-800 text-zinc-400 hover:text-white'
                            }`}
                          >
                            {isCover ? 'Art ✓' : 'Cover'}
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* ── LYRICS TAB (3 Independent Methods) ── */}
        {activeTab === 'lyrics' && (
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-zinc-900 border border-zinc-800 text-[11px]">
              <button
                onClick={() => setLyricMode('import')}
                className={`py-1.5 rounded font-medium ${lyricMode === 'import' ? 'bg-violet-600 text-white' : 'text-zinc-400 hover:text-white'}`}
              >
                LRC/SRT/ASS
              </button>
              <button
                onClick={() => setLyricMode('manual')}
                className={`py-1.5 rounded font-medium ${lyricMode === 'manual' ? 'bg-violet-600 text-white' : 'text-zinc-400 hover:text-white'}`}
              >
                Manual Sync
              </button>
              <button
                onClick={() => setLyricMode('whisper')}
                className={`py-1.5 rounded font-medium ${lyricMode === 'whisper' ? 'bg-violet-600 text-white' : 'text-zinc-400 hover:text-white'}`}
              >
                Whisper AI
              </button>
            </div>

            {lyricMode === 'import' && (
              <div className="p-3 rounded-lg border border-zinc-800 bg-zinc-900/50 space-y-2.5">
                <div className="text-xs text-zinc-300 font-medium">Method 1: Import Timed Lyrics</div>
                <p className="text-[11px] text-zinc-500">
                  Supports `.lrc` (including enhanced word-level `&lt;mm:ss.xx&gt;`), `.srt`, and `.ass` (including `\k` karaoke).
                </p>
                <label className="flex items-center justify-center gap-2 py-2.5 px-3 rounded border border-dashed border-zinc-700 hover:border-violet-500 cursor-pointer text-xs text-zinc-200 bg-zinc-950">
                  <Upload className="w-4 h-4 text-violet-400" />
                  <span>Choose LRC, SRT, or ASS File</span>
                  <input type="file" accept=".lrc,.srt,.ass,.ssa,.txt" className="hidden" onChange={handleImportTimedFile} />
                </label>
                <textarea
                  value={rawPasteText}
                  onChange={(e) => setRawPasteText(e.target.value)}
                  placeholder="Or paste raw LRC / SRT / ASS content here..."
                  className="w-full h-24 rounded bg-zinc-950 border border-zinc-800 p-2 text-xs text-zinc-200 font-mono focus:outline-none focus:border-violet-500"
                />
                <button
                  onClick={() => {
                    if (!rawPasteText.trim()) return;
                    onSetLyrics(parseAutoLyrics(rawPasteText));
                  }}
                  className="w-full py-1.5 rounded bg-violet-600 hover:bg-violet-500 text-xs font-medium text-white"
                >
                  Parse & Sync Timestamps
                </button>
              </div>
            )}

            {lyricMode === 'manual' && (
              <div className="space-y-3">
                <div className="p-3 rounded-lg border border-zinc-800 bg-zinc-900/50 space-y-2">
                  <div className="text-xs font-medium text-zinc-200">Method 2: Paste & Tap-Sync</div>
                  <textarea
                    value={rawPasteText}
                    onChange={(e) => setRawPasteText(e.target.value)}
                    placeholder="Paste plain lyrics here (one line per lyric)..."
                    className="w-full h-20 rounded bg-zinc-950 border border-zinc-800 p-2 text-xs text-zinc-200 focus:outline-none focus:border-violet-500"
                  />
                  <div className="flex gap-2">
                    <button
                      onClick={handleSplitPlainText}
                      className="flex-1 py-1.5 rounded bg-zinc-800 hover:bg-zinc-700 text-xs text-zinc-100 font-medium"
                    >
                      Split Into Lines
                    </button>
                    <button
                      onClick={() => {
                        onToggleTapSync(!tapSyncActive);
                        if (!tapSyncActive && !isPlaying) onTogglePlay();
                      }}
                      className={`flex-1 py-1.5 rounded text-xs font-medium flex items-center justify-center gap-1.5 ${
                        tapSyncActive ? 'bg-amber-500 text-black' : 'bg-violet-600 hover:bg-violet-500 text-white'
                      }`}
                    >
                      <Keyboard className="w-3.5 h-3.5" />
                      {tapSyncActive ? 'Stop Tap-Sync' : 'Start Tap-Sync'}
                    </button>
                  </div>
                  {tapSyncActive && (
                    <div className="p-2 rounded bg-amber-500/10 border border-amber-500/40 text-[11px] text-amber-200 space-y-1">
                      <div className="font-semibold">Tap-Sync Active (Line #{tapSyncIndex + 1})</div>
                      <div>• Press <kbd className="px-1 bg-zinc-800 rounded">Space</kbd> to stamp current line & advance</div>
                      <div>• Press <kbd className="px-1 bg-zinc-800 rounded">Backspace</kbd> to go back</div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {lyricMode === 'whisper' && (
              <div className="p-3 rounded-lg border border-zinc-800 bg-zinc-900/50 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-medium text-zinc-200 flex items-center gap-1.5">
                    <Cpu className="w-3.5 h-3.5 text-cyan-400" />
                    Method 3: Optional Local Whisper
                  </div>
                  <button onClick={fetchWhisperStatus} className="text-zinc-400 hover:text-white" title="Refresh status">
                    <RefreshCw className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p className="text-[11px] text-zinc-500">
                  100% local via Whisper.cpp or WhisperX. No cloud APIs. Completely optional.
                </p>

                <div className="text-[11px] space-y-1 bg-zinc-950 p-2 rounded border border-zinc-800">
                  <div className="flex justify-between">
                    <span className="text-zinc-400">whisper.cpp CLI:</span>
                    <span className={whisperStatus?.whisperCppAvailable ? 'text-emerald-400' : 'text-amber-400'}>
                      {whisperStatus?.whisperCppAvailable ? 'Detected' : 'Not on PATH'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-400">WhisperX (word-level):</span>
                    <span className={whisperStatus?.whisperXAvailable ? 'text-emerald-400' : 'text-zinc-500'}>
                      {whisperStatus?.whisperXAvailable ? 'Detected' : 'Not installed'}
                    </span>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] text-zinc-400">Model Size</label>
                  <select
                    value={selectedModel}
                    onChange={(e) => setSelectedModel(e.target.value)}
                    className="w-full rounded bg-zinc-950 border border-zinc-800 px-2 py-1.5 text-xs text-zinc-200"
                  >
                    {(whisperStatus?.models || [
                      { id: 'tiny', name: 'ggml-tiny.bin', size: '75 MB', downloaded: false },
                      { id: 'base', name: 'ggml-base.bin', size: '142 MB', downloaded: false },
                      { id: 'small', name: 'ggml-small.bin', size: '466 MB', downloaded: false },
                      { id: 'medium', name: 'ggml-medium.bin', size: '1.5 GB', downloaded: false },
                    ]).map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.id.toUpperCase()} ({m.size}) {m.downloaded ? '✓ Downloaded' : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={useWhisperX}
                    onChange={(e) => setUseWhisperX(e.target.checked)}
                    className="rounded"
                  />
                  <span>Use WhisperX for word-level alignment</span>
                </label>

                <div className="flex gap-2">
                  <button
                    disabled={transcribeBusy}
                    onClick={handleDownloadModel}
                    className="flex-1 py-1.5 rounded bg-zinc-800 hover:bg-zinc-700 disabled:opacity-50 text-xs text-zinc-200 flex items-center justify-center gap-1"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download Model
                  </button>
                  <button
                    disabled={transcribeBusy}
                    onClick={handleRunTranscription}
                    className="flex-1 py-1.5 rounded bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-xs text-white font-medium"
                  >
                    Transcribe Local
                  </button>
                </div>

                {transcribeMsg && <div className="text-[11px] text-zinc-300 bg-zinc-950 p-2 rounded border border-zinc-800">{transcribeMsg}</div>}
              </div>
            )}

            {/* Lyric Lines List & Timestamp / Word Editor */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-zinc-300">Lines ({project.lyrics.length})</span>
                <button
                  onClick={() => {
                    const lastEnd = project.lyrics[project.lyrics.length - 1]?.endTime || currentTime;
                    const newLine: LyricLine = {
                      id: `ln-${Date.now()}`,
                      text: 'New lyric line',
                      startTime: Number(lastEnd.toFixed(2)),
                      endTime: Number((lastEnd + 3).toFixed(2)),
                    };
                    newLine.words = distributeWordsEvenly(newLine);
                    onSetLyrics([...project.lyrics, newLine]);
                  }}
                  className="px-2 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-[11px] text-zinc-200 flex items-center gap-1"
                >
                  <Plus className="w-3 h-3" /> Add Line
                </button>
              </div>

              <div className="space-y-1.5 max-h-[340px] overflow-y-auto pr-1">
                {project.lyrics.map((line, idx) => {
                  const isCurrent = currentTime >= line.startTime && currentTime <= line.endTime;
                  const isTapTarget = tapSyncActive && tapSyncIndex === idx;
                  return (
                    <div
                      key={line.id}
                      className={`p-2 rounded border text-xs space-y-1.5 ${
                        isTapTarget
                          ? 'border-amber-400 bg-amber-500/10'
                          : isCurrent
                          ? 'border-violet-500 bg-violet-500/10'
                          : 'border-zinc-800 bg-zinc-900/40'
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => {
                            onSeek(line.startTime);
                            onSetTapSyncIndex(idx);
                          }}
                          className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-300 hover:text-white"
                          title="Jump to line"
                        >
                          #{idx + 1}
                        </button>
                        <input
                          value={line.text}
                          onChange={(e) => {
                            const updatedText = e.target.value;
                            onUpdateLyric(line.id, {
                              text: updatedText,
                              words: distributeWordsEvenly({ ...line, text: updatedText }),
                            });
                          }}
                          className="flex-1 bg-transparent text-zinc-100 focus:outline-none border-b border-transparent focus:border-violet-500"
                        />
                        <button
                          onClick={() => onSetLyrics(project.lyrics.filter((l) => l.id !== line.id))}
                          className="text-zinc-500 hover:text-red-400"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="flex items-center gap-2 text-[10px] font-mono text-zinc-400">
                        <label className="flex items-center gap-1">
                          Start:
                          <input
                            type="number"
                            step="0.1"
                            value={line.startTime}
                            onChange={(e) => onUpdateLyric(line.id, { startTime: Math.max(0, Number(e.target.value)) })}
                            className="w-14 bg-zinc-950 border border-zinc-800 rounded px-1 py-0.5 text-zinc-200"
                          />
                        </label>
                        <label className="flex items-center gap-1">
                          End:
                          <input
                            type="number"
                            step="0.1"
                            value={line.endTime}
                            onChange={(e) =>
                              onUpdateLyric(line.id, { endTime: Math.max(line.startTime + 0.2, Number(e.target.value)) })
                            }
                            className="w-14 bg-zinc-950 border border-zinc-800 rounded px-1 py-0.5 text-zinc-200"
                          />
                        </label>
                        <button
                          onClick={() => setExpandedWordId(expandedWordId === line.id ? null : line.id)}
                          className="ml-auto text-violet-400 hover:text-violet-300 underline"
                        >
                          Words
                        </button>
                      </div>

                      {expandedWordId === line.id && line.words && (
                        <div className="pt-1.5 border-t border-zinc-800 space-y-1">
                          {line.words.map((wd, wi) => (
                            <div key={wd.id} className="flex items-center gap-1.5 text-[10px] font-mono">
                              <span className="flex-1 truncate text-zinc-300">{wd.text}</span>
                              <input
                                type="number"
                                step="0.05"
                                value={wd.startTime}
                                onChange={(e) => {
                                  const nextWords = [...(line.words || [])];
                                  nextWords[wi] = { ...wd, startTime: Number(e.target.value) };
                                  onUpdateLyric(line.id, { words: nextWords });
                                }}
                                className="w-14 bg-zinc-950 border border-zinc-800 rounded px-1 text-zinc-200"
                              />
                              <input
                                type="number"
                                step="0.05"
                                value={wd.endTime}
                                onChange={(e) => {
                                  const nextWords = [...(line.words || [])];
                                  nextWords[wi] = { ...wd, endTime: Number(e.target.value) };
                                  onUpdateLyric(line.id, { words: nextWords });
                                }}
                                className="w-14 bg-zinc-950 border border-zinc-800 rounded px-1 text-zinc-200"
                              />
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* ── TEMPLATES TAB ── */}
        {activeTab === 'templates' && (
          <div className="space-y-3">
            <input
              value={templateSearch}
              onChange={(e) => setTemplateSearch(e.target.value)}
              placeholder="Search 40+ templates..."
              className="w-full rounded-md bg-zinc-950 border border-zinc-800 px-2.5 py-1.5 text-xs text-zinc-200 focus:outline-none focus:border-violet-500"
            />
            <div className="flex flex-wrap gap-1">
              {categories.map((cat) => (
                <button
                  key={cat}
                  onClick={() => setTemplateCat(cat)}
                  className={`px-2 py-1 rounded text-[10px] font-medium transition ${
                    templateCat === cat ? 'bg-violet-600 text-white' : 'bg-zinc-900 text-zinc-400 hover:text-white'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="space-y-2">
              {filteredTemplates.map((tpl) => {
                const active = project.templateId === tpl.id;
                return (
                  <button
                    key={tpl.id}
                    onClick={() => onSelectTemplate(tpl.id)}
                    className={`w-full text-left p-2.5 rounded-lg border transition ${
                      active
                        ? 'border-violet-500 bg-violet-500/15'
                        : 'border-zinc-800 bg-zinc-900/40 hover:border-zinc-700 hover:bg-zinc-900'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: tpl.accentColor }}
                        />
                        <span className="text-xs font-semibold text-zinc-100 truncate">{tpl.name}</span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <span className="px-1.5 py-0.5 rounded bg-zinc-800 text-[9px] font-mono text-zinc-300 uppercase">
                          {tpl.engine}
                        </span>
                        {tpl.badge && (
                          <span className="px-1.5 py-0.5 rounded bg-violet-500/20 text-violet-300 text-[9px] font-semibold">
                            {tpl.badge}
                          </span>
                        )}
                        {active && <Check className="w-3.5 h-3.5 text-violet-400" />}
                      </div>
                    </div>
                    <p className="text-[11px] text-zinc-400 mt-1 leading-snug">{tpl.description}</p>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* ── BACKGROUNDS TAB ── */}
        {activeTab === 'backgrounds' && (
          <div className="space-y-3 text-xs">
            <div className="p-3 rounded-lg border border-zinc-800 bg-zinc-900/50 space-y-3">
              <div className="font-semibold text-zinc-200">Background Mode</div>
              <div className="grid grid-cols-2 gap-1.5">
                {(['solid', 'gradient', 'image', 'video-mesh'] as const).map((mode) => (
                  <button
                    key={mode}
                    onClick={() => onUpdateSettings({ backgroundType: mode })}
                    className={`py-1.5 rounded capitalize font-medium ${
                      project.settings.backgroundType === mode
                        ? 'bg-violet-600 text-white'
                        : 'bg-zinc-800 text-zinc-400 hover:text-white'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-3 gap-2">
                <label className="space-y-1">
                  <span className="text-[10px] text-zinc-400">Base</span>
                  <input
                    type="color"
                    value={project.settings.backgroundColor}
                    onChange={(e) => onUpdateSettings({ backgroundColor: e.target.value })}
                    className="w-full h-8 rounded bg-transparent cursor-pointer"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] text-zinc-400">Grad Start</span>
                  <input
                    type="color"
                    value={project.settings.backgroundGradientStart}
                    onChange={(e) => onUpdateSettings({ backgroundGradientStart: e.target.value })}
                    className="w-full h-8 rounded bg-transparent cursor-pointer"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] text-zinc-400">Grad End</span>
                  <input
                    type="color"
                    value={project.settings.backgroundGradientEnd}
                    onChange={(e) => onUpdateSettings({ backgroundGradientEnd: e.target.value })}
                    className="w-full h-8 rounded bg-transparent cursor-pointer"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <div className="flex justify-between text-[11px] text-zinc-400">
                  <span>Background Blur</span>
                  <span>{project.settings.backgroundBlur}px</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={40}
                  value={project.settings.backgroundBlur}
                  onChange={(e) => onUpdateSettings({ backgroundBlur: Number(e.target.value) })}
                  className="w-full"
                />
              </label>

              <label className="block space-y-1">
                <div className="flex justify-between text-[11px] text-zinc-400">
                  <span>Dim / Overlay</span>
                  <span>{Math.round(project.settings.backgroundDim * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={0.9}
                  step={0.05}
                  value={project.settings.backgroundDim}
                  onChange={(e) => onUpdateSettings({ backgroundDim: Number(e.target.value) })}
                  className="w-full"
                />
              </label>
            </div>
          </div>
        )}

        {/* ── EFFECTS TAB ── */}
        {activeTab === 'effects' && (
          <div className="space-y-3 text-xs">
            <div className="p-3 rounded-lg border border-zinc-800 bg-zinc-900/50 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-zinc-200">Audio Visualizer</span>
                <input
                  type="checkbox"
                  checked={project.settings.visualizerEnabled}
                  onChange={(e) => onUpdateSettings({ visualizerEnabled: e.target.checked })}
                />
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                {(['bars', 'waveform', 'circular', 'particles', 'none'] as const).map((st) => (
                  <button
                    key={st}
                    onClick={() => onUpdateSettings({ visualizerStyle: st, visualizerEnabled: st !== 'none' })}
                    className={`py-1.5 rounded capitalize font-medium ${
                      project.settings.visualizerStyle === st
                        ? 'bg-violet-600 text-white'
                        : 'bg-zinc-800 text-zinc-400 hover:text-white'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>

              <label className="flex items-center justify-between">
                <span className="text-zinc-400">Visualizer Color</span>
                <input
                  type="color"
                  value={project.settings.visualizerColor}
                  onChange={(e) => onUpdateSettings({ visualizerColor: e.target.value })}
                  className="w-10 h-6 bg-transparent cursor-pointer"
                />
              </label>

              <label className="block space-y-1">
                <div className="flex justify-between text-[11px] text-zinc-400">
                  <span>Reactivity</span>
                  <span>{project.settings.visualizerReactivity.toFixed(1)}x</span>
                </div>
                <input
                  type="range"
                  min={0.2}
                  max={2.8}
                  step={0.1}
                  value={project.settings.visualizerReactivity}
                  onChange={(e) => onUpdateSettings({ visualizerReactivity: Number(e.target.value) })}
                  className="w-full"
                />
              </label>

              <label className="flex items-center justify-between pt-1">
                <span className="text-zinc-300">Audio-Reactive Background</span>
                <input
                  type="checkbox"
                  checked={project.settings.audioReactiveBg}
                  onChange={(e) => onUpdateSettings({ audioReactiveBg: e.target.checked })}
                />
              </label>

              <label className="block space-y-1">
                <div className="flex justify-between text-[11px] text-zinc-400">
                  <span>Vignette</span>
                  <span>{Math.round(project.settings.vignette * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={0.9}
                  step={0.05}
                  value={project.settings.vignette}
                  onChange={(e) => onUpdateSettings({ vignette: Number(e.target.value) })}
                  className="w-full"
                />
              </label>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
