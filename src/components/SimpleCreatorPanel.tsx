import React, { useEffect, useState } from 'react';
import {
  Music,
  Image as ImageIcon,
  FileText,
  Sliders,
  Upload,
  Trash2,
  ChevronDown,
  ChevronUp,
  Link2,
  Youtube,
  Loader2,
  Search,
  Wand2,
} from 'lucide-react';
import { CustomizationSettings, LyricLine, ProjectData } from '../types';
import { AUDIO_FX_PRESETS, FONT_OPTIONS, VIDEO_TEMPLATES } from '../templates';
import { formatTimecode, parseAutoLyrics, splitPlainLyrics } from '../utils/lyricsParser';
import {
  LrclibResult,
  lrclibItemToLyrics,
  searchSyncedLyrics,
  transcribeAudioInBrowser,
} from '../utils/lyricsExtractor';
import { isLocalServerAvailable } from '../utils/storageClient';

interface SimpleCreatorPanelProps {
  project: ProjectData;
  onSeek: (t: number) => void;
  onUploadAudio: (file: File) => void;
  onUploadCoverImage: (file: File) => void;
  onUploadBannerImage: (file: File) => void;
  onUseCoverUrl: (url: string) => Promise<void>;
  onUseBannerUrl: (url: string) => Promise<void>;
  onRemoveCoverImage: () => void;
  onRemoveBannerImage: () => void;
  onImportYouTube: (url: string) => Promise<void>;
  onImportYouTubeBg: (
    url: string,
    loopClip: boolean,
    startSec: number,
    durationSec: number,
    boomerang: boolean
  ) => Promise<void>;
  onRemoveBgVideo: () => void;
  onUploadChannelLogo: (file: File) => void;
  onUseChannelLogoUrl: (url: string) => Promise<void>;
  onRemoveChannelLogo: () => void;
  onSetLyrics: (lyrics: LyricLine[]) => void;
  onUpdateLyric: (id: string, patch: Partial<LyricLine>) => void;
  onSelectTemplate: (templateId: string) => void;
  onUpdateSettings: (patch: Partial<CustomizationSettings>) => void;
  syncIndex: number;
  onSetTapSyncIndex: (idx: number) => void;
}

export const SimpleCreatorPanel: React.FC<SimpleCreatorPanelProps> = ({
  project,
  onSeek,
  onUploadAudio,
  onUploadCoverImage,
  onUploadBannerImage,
  onUseCoverUrl,
  onUseBannerUrl,
  onRemoveCoverImage,
  onRemoveBannerImage,
  onImportYouTube,
  onImportYouTubeBg,
  onRemoveBgVideo,
  onUploadChannelLogo,
  onUseChannelLogoUrl,
  onRemoveChannelLogo,
  onSetLyrics,
  onUpdateLyric,
  onSelectTemplate,
  onUpdateSettings,
  syncIndex,
  onSetTapSyncIndex,
}) => {
  const [pasteBox, setPasteBox] = useState('');
  const [showLyricsList, setShowLyricsList] = useState(false);
  const [ytUrl, setYtUrl] = useState('');
  const [ytBusy, setYtBusy] = useState(false);
  const [ytMsg, setYtMsg] = useState<string | null>(null);
  const [coverUrl, setCoverUrl] = useState('');
  const [coverBusy, setCoverBusy] = useState(false);
  const [coverMsg, setCoverMsg] = useState<string | null>(null);
  const [bannerUrl, setBannerUrl] = useState('');
  const [bannerBusy, setBannerBusy] = useState(false);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);
  const [logoUrl, setLogoUrl] = useState('');
  const [logoBusy, setLogoBusy] = useState(false);
  const [ytBgUrl, setYtBgUrl] = useState('');
  const [ytBgLoop, setYtBgLoop] = useState(true);
  const [ytBgStart, setYtBgStart] = useState(10);
  const [ytBgDur, setYtBgDur] = useState(5);
  const [ytBgBoomerang, setYtBgBoomerang] = useState(true);
  const [ytBgBusy, setYtBgBusy] = useState(false);
  const [ytBgMsg, setYtBgMsg] = useState<string | null>(null);
  const [lrcQuery, setLrcQuery] = useState('');
  const [lrcBusy, setLrcBusy] = useState(false);
  const [lrcResults, setLrcResults] = useState<LrclibResult[]>([]);
  const [lrcMsg, setLrcMsg] = useState<string | null>(null);
  const [whisperModel, setWhisperModel] = useState<'Xenova/whisper-tiny' | 'Xenova/whisper-base'>('Xenova/whisper-tiny');
  const [whisperBusy, setWhisperBusy] = useState(false);
  const [whisperMsg, setWhisperMsg] = useState<string | null>(null);
  const [whisperPct, setWhisperPct] = useState<number>(0);
  const [hasLocalServer, setHasLocalServer] = useState(false);

  useEffect(() => {
    isLocalServerAvailable().then(setHasLocalServer);
  }, []);

  const coverAsset = project.images.find((i) => i.id === project.albumCoverImageId);
  const bannerAsset = project.images.find((i) => i.id === project.activeBackgroundImageId);

  const handleLyricsFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const text = await f.text();
    onSetLyrics(parseAutoLyrics(text, f.name));
    onSetTapSyncIndex(0);
  };

  return (
    <div className="w-[380px] shrink-0 border-r border-zinc-800 bg-[#0d0f15] h-full overflow-y-auto p-3.5 space-y-3.5">
      {/* 1. SONG MP3 + COVER + BANNER BG */}
      <section className="p-3.5 rounded-xl border border-zinc-800 bg-zinc-900/50 space-y-3">
        <div className="flex items-center gap-2 text-xs font-semibold text-zinc-100">
          <span className="w-5 h-5 rounded-full bg-violet-600/25 text-violet-300 flex items-center justify-center text-[11px]">1</span>
          <span>Song & Artwork</span>
        </div>

        <label className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg border border-dashed border-zinc-700 hover:border-violet-500 bg-zinc-950/70 cursor-pointer transition">
          <div className="flex items-center gap-2.5 min-w-0">
            <Music className="w-4 h-4 text-violet-400 shrink-0" />
            <div className="min-w-0">
              <div className="text-xs font-medium text-zinc-200 truncate">
                {project.audio ? project.audio.name : 'Upload Song (MP3 / WAV)'}
              </div>
              {project.audio && (
                <div className="text-[10px] text-emerald-400">
                  Loaded • {formatTimecode(project.audioDuration)}
                </div>
              )}
            </div>
          </div>
          <span className="px-2 py-1 rounded bg-zinc-800 text-[10px] font-medium text-zinc-300 shrink-0">
            {project.audio ? 'Change' : 'Browse'}
          </span>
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

        {/* Paste YouTube URL for Song + Captions (Local Desktop Mode Only) */}
        {hasLocalServer && (
          <div className="space-y-1">
            <div className="flex gap-1.5">
              <div className="flex-1 flex items-center gap-1.5 rounded-md bg-zinc-950 border border-zinc-800 px-2 py-1">
                <Youtube className="w-3.5 h-3.5 text-red-400 shrink-0" />
                <input
                  value={ytUrl}
                  onChange={(e) => setYtUrl(e.target.value)}
                  placeholder="Paste YouTube link (local yt-dlp)..."
                  className="w-full bg-transparent text-[11px] text-zinc-100 focus:outline-none"
                />
              </div>
              <button
                type="button"
                disabled={ytBusy || !ytUrl.trim()}
                onClick={async () => {
                  setYtBusy(true);
                  setYtMsg(null);
                  try {
                    await onImportYouTube(ytUrl.trim());
                    setYtUrl('');
                    setYtMsg('Fetched audio & captions!');
                  } catch (err) {
                    setYtMsg((err as Error).message);
                  } finally {
                    setYtBusy(false);
                  }
                }}
                className="px-2.5 py-1 rounded-md bg-zinc-800 hover:bg-zinc-700 disabled:opacity-40 text-[11px] font-medium text-zinc-100 flex items-center gap-1 shrink-0"
              >
                {ytBusy ? <Loader2 className="w-3 h-3 animate-spin" /> : 'Fetch'}
              </button>
            </div>
            {ytMsg && <div className="text-[10px] text-zinc-400 leading-snug">{ytMsg}</div>}
          </div>
        )}

        <div className="grid grid-cols-2 gap-2.5">
          <div className="relative">
            <label className="rounded-lg border border-dashed border-zinc-700 hover:border-emerald-500 bg-zinc-950/70 p-2 cursor-pointer flex flex-col items-center justify-center gap-1.5 text-center transition min-h-[82px] relative overflow-hidden">
              {coverAsset ? (
                <>
                  <img src={coverAsset.url} alt="Cover" className="absolute inset-0 w-full h-full object-cover opacity-45" />
                  <span className="relative z-10 text-[11px] font-semibold text-white bg-black/65 px-2 py-0.5 rounded">Cover Art ✓</span>
                </>
              ) : (
                <>
                  <ImageIcon className="w-4 h-4 text-emerald-400" />
                  <span className="text-[11px] text-zinc-300 font-medium">Cover Image</span>
                </>
              )}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) onUploadCoverImage(f);
                }}
              />
            </label>
            {coverAsset && (
              <button
                type="button"
                onClick={onRemoveCoverImage}
                className="absolute top-1 right-1 z-20 p-1 rounded bg-black/75 hover:bg-red-600 text-zinc-200"
                title="Remove Cover Image"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            )}
          </div>

          <div className="relative">
            <label className="rounded-lg border border-dashed border-zinc-700 hover:border-sky-500 bg-zinc-950/70 p-2 cursor-pointer flex flex-col items-center justify-center gap-1.5 text-center transition min-h-[82px] relative overflow-hidden">
              {bannerAsset ? (
                <>
                  <img src={bannerAsset.url} alt="Banner" className="absolute inset-0 w-full h-full object-cover opacity-45" />
                  <span className="relative z-10 text-[11px] font-semibold text-white bg-black/65 px-2 py-0.5 rounded">Banner BG ✓</span>
                </>
              ) : (
                <>
                  <Upload className="w-4 h-4 text-sky-400" />
                  <span className="text-[11px] text-zinc-300 font-medium">Banner / BG</span>
                </>
              )}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) onUploadBannerImage(f);
                }}
              />
            </label>
            {bannerAsset && (
              <button
                type="button"
                onClick={onRemoveBannerImage}
                className="absolute top-1 right-1 z-20 p-1 rounded bg-black/75 hover:bg-red-600 text-zinc-200"
                title="Remove Banner Image"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>

        {/* Paste Cover Image URL */}
        <div className="space-y-1">
          <div className="flex gap-1.5">
            <div className="flex-1 flex items-center gap-1.5 rounded-md bg-zinc-950 border border-zinc-800 px-2 py-1">
              <Link2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <input
                value={coverUrl}
                onChange={(e) => setCoverUrl(e.target.value)}
                placeholder="Paste cover image URL..."
                className="w-full bg-transparent text-[11px] text-zinc-100 focus:outline-none"
              />
            </div>
            <button
              type="button"
              disabled={coverBusy || !coverUrl.trim()}
              onClick={async () => {
                setCoverBusy(true);
                setCoverMsg(null);
                try {
                  await onUseCoverUrl(coverUrl.trim());
                  setCoverUrl('');
                  setCoverMsg('Cover image applied!');
                } catch (err) {
                  setCoverMsg((err as Error).message);
                } finally {
                  setCoverBusy(false);
                }
              }}
              className="px-2.5 py-1 rounded-md bg-zinc-800 hover:bg-zinc-700 disabled:opacity-40 text-[11px] font-medium text-zinc-100 shrink-0"
            >
              {coverBusy ? <Loader2 className="w-3 h-3 animate-spin" /> : 'Cover Link'}
            </button>
          </div>
          {coverMsg && <div className="text-[10px] text-zinc-400">{coverMsg}</div>}
        </div>

        {/* Paste Banner Image URL */}
        <div className="space-y-1">
          <div className="flex gap-1.5">
            <div className="flex-1 flex items-center gap-1.5 rounded-md bg-zinc-950 border border-zinc-800 px-2 py-1">
              <Link2 className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <input
                value={bannerUrl}
                onChange={(e) => setBannerUrl(e.target.value)}
                placeholder="Paste banner image URL..."
                className="w-full bg-transparent text-[11px] text-zinc-100 focus:outline-none"
              />
            </div>
            <button
              type="button"
              disabled={bannerBusy || !bannerUrl.trim()}
              onClick={async () => {
                setBannerBusy(true);
                setBannerMsg(null);
                try {
                  await onUseBannerUrl(bannerUrl.trim());
                  setBannerUrl('');
                  setBannerMsg('Banner image applied!');
                } catch (err) {
                  setBannerMsg((err as Error).message);
                } finally {
                  setBannerBusy(false);
                }
              }}
              className="px-2.5 py-1 rounded-md bg-zinc-800 hover:bg-zinc-700 disabled:opacity-40 text-[11px] font-medium text-zinc-100 shrink-0"
            >
              {bannerBusy ? <Loader2 className="w-3 h-3 animate-spin" /> : 'Use Link'}
            </button>
          </div>
          {bannerMsg && <div className="text-[10px] text-zinc-400">{bannerMsg}</div>}
        </div>

        {/* YouTube Looping Background Video / GIF Clip (Local Mode) */}
        {hasLocalServer && (
          <div className="p-2.5 rounded-lg bg-zinc-950/70 border border-zinc-800 space-y-2">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-medium text-zinc-200 flex items-center gap-1.5">
                <Youtube className="w-3.5 h-3.5 text-sky-400" />
                BG Video (YouTube)
              </span>
              {project.backgroundVideo && (
                <button
                  type="button"
                  onClick={onRemoveBgVideo}
                  className="text-red-400 hover:text-red-300 text-[10px]"
                >
                  Remove BG Video
                </button>
              )}
            </div>
            <div className="flex gap-1.5">
              <input
                value={ytBgUrl}
                onChange={(e) => setYtBgUrl(e.target.value)}
                placeholder="Paste YouTube video link..."
                className="flex-1 rounded bg-zinc-900 border border-zinc-800 px-2 py-1 text-[11px] text-zinc-100 focus:outline-none"
              />
              <button
                type="button"
                disabled={ytBgBusy || !ytBgUrl.trim()}
                onClick={async () => {
                  setYtBgBusy(true);
                  setYtBgMsg(null);
                  try {
                    await onImportYouTubeBg(ytBgUrl.trim(), ytBgLoop, ytBgStart, ytBgDur, ytBgBoomerang);
                    setYtBgUrl('');
                    setYtBgMsg(ytBgLoop ? 'Looping BG video ready!' : 'Full BG video ready!');
                  } catch (err) {
                    setYtBgMsg((err as Error).message);
                  } finally {
                    setYtBgBusy(false);
                  }
                }}
                className="px-2.5 py-1 rounded bg-sky-600 hover:bg-sky-500 disabled:opacity-40 text-[11px] font-medium text-white shrink-0 flex items-center gap-1"
              >
                {ytBgBusy ? <Loader2 className="w-3 h-3 animate-spin" /> : ytBgLoop ? 'Get Loop' : 'Get Full'}
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 text-[10px] text-zinc-400">
              <label className="flex items-center gap-1 cursor-pointer text-zinc-200 font-medium">
                <input
                  type="checkbox"
                  checked={ytBgLoop}
                  onChange={(e) => setYtBgLoop(e.target.checked)}
                />
                Loop Clip
              </label>
              {ytBgLoop && (
                <>
                  <label className="flex items-center gap-1">
                    Start(s):
                    <input
                      type="number"
                      min={0}
                      value={ytBgStart}
                      onChange={(e) => setYtBgStart(Math.max(0, Number(e.target.value)))}
                      className="w-11 bg-zinc-900 border border-zinc-800 rounded px-1 py-0.5 text-zinc-200"
                    />
                  </label>
                  <label className="flex items-center gap-1">
                    Len(s):
                    <input
                      type="number"
                      min={2}
                      max={15}
                      value={ytBgDur}
                      onChange={(e) => setYtBgDur(Math.max(2, Math.min(15, Number(e.target.value))))}
                      className="w-10 bg-zinc-900 border border-zinc-800 rounded px-1 py-0.5 text-zinc-200"
                    />
                  </label>
                  <label className="flex items-center gap-1 ml-auto cursor-pointer text-zinc-300">
                    <input
                      type="checkbox"
                      checked={ytBgBoomerang}
                      onChange={(e) => setYtBgBoomerang(e.target.checked)}
                    />
                    Boomerang
                  </label>
                </>
              )}
            </div>
            {project.backgroundVideo && (
              <div className="text-[10px] text-emerald-400 truncate">Active: {project.backgroundVideo.name}</div>
            )}
            {ytBgMsg && <div className="text-[10px] text-zinc-400">{ytBgMsg}</div>}
          </div>
        )}

        <div className="grid grid-cols-2 gap-2">
          <input
            value={project.settings.songTitle}
            onChange={(e) => onUpdateSettings({ songTitle: e.target.value })}
            placeholder="Song Title"
            className="rounded-md bg-zinc-950 border border-zinc-800 px-2.5 py-1.5 text-xs text-zinc-100 focus:outline-none focus:border-violet-500"
          />
          <input
            value={project.settings.artistName}
            onChange={(e) => onUpdateSettings({ artistName: e.target.value })}
            placeholder="Artist Name"
            className="rounded-md bg-zinc-950 border border-zinc-800 px-2.5 py-1.5 text-xs text-zinc-100 focus:outline-none focus:border-violet-500"
          />
        </div>

        {/* Background Overlay Color + Opacity */}
        <div className="grid grid-cols-2 gap-2 items-center pt-1">
          <label className="flex items-center justify-between bg-zinc-950 px-2.5 py-1.5 rounded border border-zinc-800">
            <span className="text-[11px] text-zinc-400">BG Overlay</span>
            <input
              type="color"
              value={project.settings.backgroundOverlayColor || '#000000'}
              onChange={(e) => onUpdateSettings({ backgroundOverlayColor: e.target.value })}
              className="w-5 h-5 bg-transparent cursor-pointer"
            />
          </label>
          <label className="space-y-0.5">
            <span className="text-[10px] text-zinc-400">
              Overlay Opacity ({Math.round((project.settings.backgroundDim ?? 0.45) * 100)}%)
            </span>
            <input
              type="range"
              min={0}
              max={0.9}
              step={0.05}
              value={project.settings.backgroundDim ?? 0.45}
              onChange={(e) => onUpdateSettings({ backgroundDim: Number(e.target.value) })}
              className="w-full"
            />
          </label>
        </div>
      </section>

      {/* 2. LYRICS (LRC / SRT / ASS OR PLAIN TEXT) */}
      <section className="p-3.5 rounded-xl border border-zinc-800 bg-zinc-900/50 space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-semibold text-zinc-100">
            <span className="w-5 h-5 rounded-full bg-violet-600/25 text-violet-300 flex items-center justify-center text-[11px]">2</span>
            <span>Lyrics</span>
          </div>
          <span className="text-[11px] text-zinc-400">{project.lyrics.length} lines</span>
        </div>

        <label className="flex items-center justify-center gap-2 py-2 px-3 rounded-lg border border-dashed border-zinc-700 hover:border-violet-500 bg-zinc-950/70 cursor-pointer text-xs text-zinc-200 transition">
          <FileText className="w-4 h-4 text-violet-400" />
          <span>Upload LRC / SRT / ASS File</span>
          <input type="file" accept=".lrc,.srt,.ass,.ssa,.txt" className="hidden" onChange={handleLyricsFile} />
        </label>

        {/* Auto-Get Lyrics: 1. Search Synced Lyrics (LRCLIB) + 2. In-Browser AI Transcriber */}
        <div className="p-2.5 rounded-lg bg-zinc-950/80 border border-zinc-800 space-y-2.5">
          <div className="text-[11px] font-medium text-zinc-200 flex items-center justify-between">
            <span>Auto-Get Lyrics (No LRC Needed)</span>
          </div>

          {/* Search Synced Lyrics by Song/Artist */}
          <div className="flex gap-1.5">
            <div className="flex-1 flex items-center gap-1.5 rounded bg-zinc-900 border border-zinc-800 px-2 py-1">
              <Search className="w-3 h-3 text-emerald-400 shrink-0" />
              <input
                value={lrcQuery}
                onChange={(e) => setLrcQuery(e.target.value)}
                placeholder={`${project.settings.songTitle || 'Song'} ${project.settings.artistName || ''}`.trim()}
                className="w-full bg-transparent text-[11px] text-zinc-100 focus:outline-none"
              />
            </div>
            <button
              type="button"
              disabled={lrcBusy}
              onClick={async () => {
                const q = lrcQuery.trim() || `${project.settings.songTitle} ${project.settings.artistName}`.trim();
                if (!q) return;
                setLrcBusy(true);
                setLrcMsg(null);
                setLrcResults([]);
                try {
                  const found = await searchSyncedLyrics(q);
                  setLrcResults(found);
                  if (found.length === 0) setLrcMsg('No online lyrics found—try Auto-Transcribe below!');
                } catch (err) {
                  setLrcMsg((err as Error).message);
                } finally {
                  setLrcBusy(false);
                }
              }}
              className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-[11px] font-medium text-white shrink-0 flex items-center gap-1"
            >
              {lrcBusy ? <Loader2 className="w-3 h-3 animate-spin" /> : 'Find LRC'}
            </button>
          </div>

          {lrcResults.length > 0 && (
            <div className="space-y-1 max-h-28 overflow-y-auto">
              {lrcResults.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    const parsed = lrclibItemToLyrics(item);
                    if (parsed.length > 0) {
                      onSetLyrics(parsed);
                      onSetTapSyncIndex(0);
                      setLrcResults([]);
                      setLrcMsg(`Loaded ${parsed.length} lines from "${item.trackName}"!`);
                    }
                  }}
                  className="w-full text-left px-2 py-1.5 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 flex items-center justify-between gap-2 text-[10px]"
                >
                  <span className="truncate text-zinc-200">
                    {item.trackName} — <span className="text-zinc-400">{item.artistName}</span>
                  </span>
                  <span
                    className={`px-1.5 py-0.5 rounded shrink-0 font-semibold ${
                      item.syncedLyrics ? 'bg-emerald-500/20 text-emerald-300' : 'bg-zinc-800 text-zinc-400'
                    }`}
                  >
                    {item.syncedLyrics ? 'SYNCED' : 'PLAIN'}
                  </span>
                </button>
              ))}
            </div>
          )}
          {lrcMsg && <div className="text-[10px] text-zinc-400">{lrcMsg}</div>}

          {/* In-Browser AI Audio Transcriber (Whisper) */}
          <div className="pt-2 border-t border-zinc-800/80 space-y-1.5">
            <div className="flex gap-1.5">
              <select
                value={whisperModel}
                disabled={whisperBusy}
                onChange={(e) => setWhisperModel(e.target.value as 'Xenova/whisper-tiny' | 'Xenova/whisper-base')}
                className="flex-1 rounded bg-zinc-900 border border-zinc-800 px-2 py-1 text-[10px] text-zinc-200"
              >
                <option value="Xenova/whisper-tiny">AI Transcribe: Tiny (Fast ~40MB)</option>
                <option value="Xenova/whisper-base">AI Transcribe: Base (Better ~75MB)</option>
              </select>
              <button
                type="button"
                disabled={whisperBusy || !project.audio?.url}
                onClick={async () => {
                  if (!project.audio?.url) return;
                  setWhisperBusy(true);
                  setWhisperPct(0);
                  setWhisperMsg('Starting local browser AI...');
                  try {
                    const lines = await transcribeAudioInBrowser(project.audio.url, whisperModel, (msg, pct) => {
                      setWhisperMsg(msg);
                      if (typeof pct === 'number') setWhisperPct(pct);
                    });
                    if (lines.length > 0) {
                      onSetLyrics(lines);
                      onSetTapSyncIndex(0);
                    }
                  } catch (err) {
                    setWhisperMsg(`Transcribe error: ${(err as Error).message}`);
                  } finally {
                    setWhisperBusy(false);
                  }
                }}
                className="px-2.5 py-1 rounded bg-violet-600 hover:bg-violet-500 disabled:opacity-40 text-[11px] font-medium text-white shrink-0 flex items-center gap-1"
                title="Extract timestamped lyrics directly from the uploaded song in your browser"
              >
                {whisperBusy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Wand2 className="w-3 h-3" />}
                <span>Transcribe</span>
              </button>
            </div>
            {whisperBusy && (
              <div className="h-1.5 rounded-full bg-zinc-800 overflow-hidden">
                <div className="h-full bg-violet-500 transition-all" style={{ width: `${whisperPct}%` }} />
              </div>
            )}
            {whisperMsg && <div className="text-[10px] text-zinc-400 leading-snug">{whisperMsg}</div>}
          </div>
        </div>

        <textarea
          value={pasteBox}
          onChange={(e) => setPasteBox(e.target.value)}
          placeholder="No LRC file? Paste plain lyrics here (one line per row), click Load, then use the Sync button on the player bar!"
          className="w-full h-20 rounded-md bg-zinc-950 border border-zinc-800 p-2 text-xs text-zinc-200 focus:outline-none focus:border-violet-500"
        />

        <button
          onClick={() => {
            if (!pasteBox.trim()) return;
            const isTimed = /\[\d+:\d+/.test(pasteBox) || pasteBox.includes('-->') || pasteBox.includes('Dialogue:');
            onSetLyrics(isTimed ? parseAutoLyrics(pasteBox) : splitPlainLyrics(pasteBox));
            onSetTapSyncIndex(0);
          }}
          className="w-full py-1.5 rounded-md bg-violet-600 hover:bg-violet-500 text-xs font-semibold text-white transition"
        >
          Load Pasted Lyrics
        </button>

        <button
          onClick={() => setShowLyricsList(!showLyricsList)}
          className="w-full flex items-center justify-between text-[11px] text-zinc-400 hover:text-zinc-200 pt-1"
        >
          <span>Edit timestamps / lines ({project.lyrics.length})</span>
          {showLyricsList ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>

        {showLyricsList && (
          <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
            {project.lyrics.map((ln, idx) => {
              const isSyncTarget = idx === syncIndex;
              return (
                <div
                  key={ln.id}
                  className={`flex items-center gap-1.5 text-[11px] p-1.5 rounded border ${
                    isSyncTarget ? 'bg-amber-500/10 border-amber-500/60' : 'bg-zinc-950 border-zinc-800'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSeek(ln.startTime)}
                    className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-300 hover:text-white"
                    title="Jump playhead to this line's timestamp"
                  >
                    #{idx + 1}
                  </button>
                  <input
                    value={ln.text}
                    onChange={(e) => onUpdateLyric(ln.id, { text: e.target.value })}
                    className="flex-1 bg-transparent text-zinc-200 focus:outline-none min-w-0"
                  />
                  <input
                    type="number"
                    step="0.1"
                    value={ln.startTime}
                    onChange={(e) => onUpdateLyric(ln.id, { startTime: Math.max(0, Number(e.target.value)) })}
                    className="w-12 bg-zinc-900 border border-zinc-800 rounded px-1 text-[10px] font-mono text-zinc-300"
                  />
                  <button
                    type="button"
                    onClick={() => onSetTapSyncIndex(idx)}
                    className={`px-1.5 py-0.5 rounded text-[9px] font-semibold shrink-0 ${
                      isSyncTarget ? 'bg-amber-500 text-black' : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700'
                    }`}
                    title="Set this line as the starting point for Sync"
                  >
                    {isSyncTarget ? 'Target' : 'Sync Here'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onSetLyrics(project.lyrics.filter((l) => l.id !== ln.id))}
                    className="text-zinc-500 hover:text-red-400"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 3. LOOK & VISUALIZER TUNING */}
      <section className="p-3.5 rounded-xl border border-zinc-800 bg-zinc-900/50 space-y-3 text-xs">
        <div className="flex items-center gap-2 font-semibold text-zinc-100">
          <Sliders className="w-3.5 h-3.5 text-violet-400" />
          <span>Disc Style, Lyrics & Visualizer</span>
        </div>

        {/* Lyric Style */}
        <div className="space-y-1">
          <span className="text-[11px] text-zinc-400">Lyric Animation Style</span>
          <select
            value={project.templateId || 'apple-scroll'}
            onChange={(e) => onSelectTemplate(e.target.value)}
            className="w-full rounded bg-zinc-950 border border-zinc-800 px-2 py-1.5 text-zinc-100"
          >
            {VIDEO_TEMPLATES.map((tpl) => (
              <option key={tpl.id} value={tpl.id}>
                {tpl.name}
              </option>
            ))}
          </select>
        </div>

        {/* Cover / Rotating Disc Style + Gap + Show Card Toggle */}
        <div className="space-y-2">
          <div className="space-y-1">
            <span className="text-[11px] text-zinc-400">Cover / Rotating Disc Style</span>
            <select
              value={project.settings.coverStyle || 'sleeve-vinyl-right'}
              onChange={(e) =>
                onUpdateSettings({ coverStyle: e.target.value as CustomizationSettings['coverStyle'] })
              }
              className="w-full rounded bg-zinc-950 border border-zinc-800 px-2 py-1.5 text-zinc-100"
            >
              <option value="sleeve-vinyl-right">Album Sleeve + Rotating Vinyl (Peeking)</option>
              <option value="turntable-disc">Full Rotating Turntable + Tonearm</option>
              <option value="floating-vinyl-glow">Spinning Vinyl + Neon Glow Ring</option>
              <option value="cd-jewel">Spinning Iridescent CD Disc</option>
              <option value="cover-only">Clean Rounded Cover Only</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2 items-center">
            <label className="space-y-0.5">
              <span className="text-[10px] text-zinc-400">Cover–Title Gap ({project.settings.coverTitleGap ?? 44}px)</span>
              <input
                type="range"
                min={12}
                max={120}
                value={project.settings.coverTitleGap ?? 44}
                onChange={(e) => onUpdateSettings({ coverTitleGap: Number(e.target.value) })}
                className="w-full"
              />
            </label>
            <label className="flex items-center justify-between bg-zinc-950 px-2.5 py-1.5 rounded border border-zinc-800 text-[11px] text-zinc-200">
              <span>Show Cover Card</span>
              <input
                type="checkbox"
                checked={project.settings.showCoverCard ?? true}
                onChange={(e) => onUpdateSettings({ showCoverCard: e.target.checked })}
              />
            </label>
          </div>
        </div>

        {/* Visualizer Variant & Placement */}
        <div className="p-2.5 rounded-lg bg-zinc-950/80 border border-zinc-800 space-y-2.5">
          <label className="flex items-center justify-between text-[11px] font-medium text-zinc-200">
            <span>Enable Audio Visualizer</span>
            <input
              type="checkbox"
              checked={project.settings.visualizerEnabled}
              onChange={(e) => onUpdateSettings({ visualizerEnabled: e.target.checked })}
            />
          </label>

          {project.settings.visualizerEnabled && (
            <>
              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="text-[10px] text-zinc-400">Visualizer Variant</span>
                  <select
                    value={project.settings.visualizerVariant || 'layered-wave'}
                    onChange={(e) =>
                      onUpdateSettings({
                        visualizerVariant: e.target.value as CustomizationSettings['visualizerVariant'],
                      })
                    }
                    className="w-full rounded bg-zinc-900 border border-zinc-800 px-1.5 py-1 text-[11px] text-zinc-100"
                  >
                    <option value="stereo-lcr">Stereo Left — Center — Right (3D Audio)</option>
                    <option value="layered-wave">Layered Gradient Wave</option>
                    <option value="mirrored-wave">Mirrored Symmetric Wave</option>
                    <option value="bars">Equalizer Bars</option>
                    <option value="circular-ring">Circular Spectrum Ring</option>
                    <option value="spectrum-line">Smooth Glow Line</option>
                    <option value="dual-dots">Dot Matrix Equalizer</option>
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-[10px] text-zinc-400">Placement</span>
                  <select
                    value={project.settings.visualizerPlacement || 'under-cover'}
                    onChange={(e) =>
                      onUpdateSettings({
                        visualizerPlacement: e.target.value as CustomizationSettings['visualizerPlacement'],
                      })
                    }
                    className="w-full rounded bg-zinc-900 border border-zinc-800 px-1.5 py-1 text-[11px] text-zinc-100"
                  >
                    <option value="under-cover">Under Cover / Disc</option>
                    <option value="bottom-full">Bottom Full-Width</option>
                    <option value="under-lyrics">Under Lyrics</option>
                    <option value="custom">Custom Position</option>
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <label className="space-y-0.5">
                  <span className="text-[10px] text-zinc-400">Move X ({project.settings.visualizerX || 0}%)</span>
                  <input
                    type="range"
                    min={-100}
                    max={100}
                    value={project.settings.visualizerX || 0}
                    onChange={(e) => onUpdateSettings({ visualizerX: Number(e.target.value) })}
                    className="w-full"
                  />
                </label>
                <label className="space-y-0.5">
                  <span className="text-[10px] text-zinc-400">Move Y ({project.settings.visualizerY || 0}%)</span>
                  <input
                    type="range"
                    min={-100}
                    max={100}
                    value={project.settings.visualizerY || 0}
                    onChange={(e) => onUpdateSettings({ visualizerY: Number(e.target.value) })}
                    className="w-full"
                  />
                </label>
                <label className="space-y-0.5">
                  <span className="text-[10px] text-zinc-400">Size ({(project.settings.visualizerScale || 1).toFixed(1)}x)</span>
                  <input
                    type="range"
                    min={0.5}
                    max={2.0}
                    step={0.1}
                    value={project.settings.visualizerScale || 1}
                    onChange={(e) => onUpdateSettings({ visualizerScale: Number(e.target.value) })}
                    className="w-full"
                  />
                </label>
              </div>
            </>
          )}
        </div>

        <select
          value={project.settings.fontFamily}
          onChange={(e) => onUpdateSettings({ fontFamily: e.target.value })}
          className="w-full rounded bg-zinc-950 border border-zinc-800 px-2 py-1.5 text-zinc-100"
        >
          {FONT_OPTIONS.map((f) => (
            <option key={f.label} value={f.value}>
              {f.label}
            </option>
          ))}
        </select>

        <div className="grid grid-cols-3 gap-2">
          <label className="flex items-center justify-between bg-zinc-950 px-2 py-1.5 rounded border border-zinc-800">
            <span className="text-[10px] text-zinc-400">Lyrics</span>
            <input
              type="color"
              value={project.settings.textColor}
              onChange={(e) => onUpdateSettings({ textColor: e.target.value })}
              className="w-5 h-5 bg-transparent cursor-pointer"
            />
          </label>
          <label className="flex items-center justify-between bg-zinc-950 px-2 py-1.5 rounded border border-zinc-800">
            <span className="text-[10px] text-zinc-400">Viz 1</span>
            <input
              type="color"
              value={project.settings.visualizerColor}
              onChange={(e) => onUpdateSettings({ visualizerColor: e.target.value })}
              className="w-5 h-5 bg-transparent cursor-pointer"
            />
          </label>
          <label className="flex items-center justify-between bg-zinc-950 px-2 py-1.5 rounded border border-zinc-800">
            <span className="text-[10px] text-zinc-400">Viz 2</span>
            <input
              type="color"
              value={project.settings.secondaryColor}
              onChange={(e) => onUpdateSettings({ secondaryColor: e.target.value })}
              className="w-5 h-5 bg-transparent cursor-pointer"
            />
          </label>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <label className="space-y-1">
            <span className="text-[10px] text-zinc-400">Text Size ({project.settings.fontSize}px)</span>
            <input
              type="range"
              min={32}
              max={90}
              value={project.settings.fontSize}
              onChange={(e) => onUpdateSettings({ fontSize: Number(e.target.value) })}
              className="w-full"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[10px] text-zinc-400">BG Blur ({project.settings.backgroundBlur}px)</span>
            <input
              type="range"
              min={0}
              max={40}
              value={project.settings.backgroundBlur}
              onChange={(e) => onUpdateSettings({ backgroundBlur: Number(e.target.value) })}
              className="w-full"
            />
          </label>
        </div>
      </section>

      {/* 4. AUDIO EFFECTS (8D, 3D, BASS BOOST, NIGHTCORE, LO-FI, REVERB) */}
      <section className="p-3.5 rounded-xl border border-zinc-800 bg-zinc-900/50 space-y-2.5 text-xs">
        <div className="flex items-center justify-between font-semibold text-zinc-100">
          <span>Audio Effects</span>
          <span className="text-[10px] px-1.5 py-0.5 rounded bg-violet-500/15 text-violet-300">Live + MP4</span>
        </div>

        <select
          value={project.settings.audioEffect || 'none'}
          onChange={(e) => {
            const key = e.target.value as CustomizationSettings['audioEffect'];
            const preset = AUDIO_FX_PRESETS[key];
            onUpdateSettings({
              audioEffect: key,
              audioSpeed: preset.audioSpeed,
              audioBassBoost: preset.audioBassBoost,
              audioReverb: preset.audioReverb,
              audioPanSpeed: preset.audioPanSpeed,
              audioLowPass: preset.audioLowPass,
            });
          }}
          className="w-full rounded bg-zinc-950 border border-zinc-800 px-2 py-1.5 text-zinc-100"
        >
          {Object.entries(AUDIO_FX_PRESETS).map(([key, p]) => (
            <option key={key} value={key}>
              {p.label}
            </option>
          ))}
        </select>

        <div className="grid grid-cols-2 gap-2">
          <label className="space-y-0.5">
            <span className="text-[10px] text-zinc-400">Speed/Pitch ({(project.settings.audioSpeed || 1).toFixed(2)}x)</span>
            <input
              type="range"
              min={0.75}
              max={1.35}
              step={0.02}
              value={project.settings.audioSpeed || 1}
              onChange={(e) => onUpdateSettings({ audioSpeed: Number(e.target.value) })}
              className="w-full"
            />
          </label>
          <label className="space-y-0.5">
            <span className="text-[10px] text-zinc-400">Bass Boost (+{project.settings.audioBassBoost || 0}dB)</span>
            <input
              type="range"
              min={0}
              max={15}
              step={1}
              value={project.settings.audioBassBoost || 0}
              onChange={(e) => onUpdateSettings({ audioBassBoost: Number(e.target.value) })}
              className="w-full"
            />
          </label>
          <label className="space-y-0.5">
            <span className="text-[10px] text-zinc-400">Reverb ({Math.round((project.settings.audioReverb || 0) * 100)}%)</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={project.settings.audioReverb || 0}
              onChange={(e) => onUpdateSettings({ audioReverb: Number(e.target.value) })}
              className="w-full"
            />
          </label>
          <label className="space-y-0.5">
            <span className="text-[10px] text-zinc-400">8D/3D Pan ({(project.settings.audioPanSpeed || 0).toFixed(2)}Hz)</span>
            <input
              type="range"
              min={0}
              max={0.8}
              step={0.02}
              value={project.settings.audioPanSpeed || 0}
              onChange={(e) => onUpdateSettings({ audioPanSpeed: Number(e.target.value) })}
              className="w-full"
            />
          </label>
        </div>
      </section>

      {/* 5. YOUTUBE CHANNEL & SUBSCRIBE OVERLAY */}
      <section className="p-3.5 rounded-xl border border-zinc-800 bg-zinc-900/50 space-y-2.5 text-xs">
        <div className="flex items-center justify-between font-semibold text-zinc-100">
          <span>YouTube Channel & CTA</span>
          <span className="text-[10px] px-1.5 py-0.5 rounded bg-red-500/15 text-red-400">@mytunes</span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <label className="flex items-center justify-between bg-zinc-950 px-2.5 py-1.5 rounded border border-zinc-800 text-[11px] text-zinc-200">
            <span>Channel Badge</span>
            <input
              type="checkbox"
              checked={Boolean(project.settings.showChannelBadge)}
              onChange={(e) => onUpdateSettings({ showChannelBadge: e.target.checked })}
            />
          </label>
          <label className="flex items-center justify-between bg-zinc-950 px-2.5 py-1.5 rounded border border-zinc-800 text-[11px] text-zinc-200">
            <span>Subscribe & Like</span>
            <input
              type="checkbox"
              checked={Boolean(project.settings.showSubscribeLike)}
              onChange={(e) => onUpdateSettings({ showSubscribeLike: e.target.checked })}
            />
          </label>
        </div>

        {(project.settings.showChannelBadge || project.settings.showSubscribeLike) && (
          <div className="space-y-2 pt-1">
            <div className="grid grid-cols-2 gap-2">
              <input
                value={project.settings.channelName || ''}
                onChange={(e) => onUpdateSettings({ channelName: e.target.value })}
                placeholder="Channel Name"
                className="rounded bg-zinc-950 border border-zinc-800 px-2 py-1.5 text-zinc-100"
              />
              <input
                value={project.settings.channelHandle || ''}
                onChange={(e) => onUpdateSettings({ channelHandle: e.target.value })}
                placeholder="@mytunes"
                className="rounded bg-zinc-950 border border-zinc-800 px-2 py-1.5 text-zinc-100"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="relative flex items-center">
                <label className="w-full flex items-center justify-center gap-1.5 py-1.5 px-2 rounded border border-dashed border-zinc-700 hover:border-red-500 bg-zinc-950 cursor-pointer text-[11px] text-zinc-200">
                  <Upload className="w-3.5 h-3.5 text-red-400" />
                  <span>{project.channelLogoImageId ? 'Logo ✓' : 'Channel Logo'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) onUploadChannelLogo(f);
                    }}
                  />
                </label>
                {project.channelLogoImageId && (
                  <button
                    type="button"
                    onClick={onRemoveChannelLogo}
                    className="ml-1 p-1.5 rounded bg-zinc-900 hover:bg-red-600 text-zinc-300"
                    title="Remove Channel Logo"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
              </div>

              <select
                value={project.settings.youtubeCorner || 'top-left'}
                onChange={(e) =>
                  onUpdateSettings({ youtubeCorner: e.target.value as CustomizationSettings['youtubeCorner'] })
                }
                className="rounded bg-zinc-950 border border-zinc-800 px-2 py-1.5 text-[11px] text-zinc-200"
                title="Channel Badge Position"
              >
                <option value="top-left">Badge: Top Left</option>
                <option value="top-right">Badge: Top Right</option>
                <option value="bottom-left">Badge: Bottom Left</option>
              </select>
            </div>

            {project.settings.showSubscribeLike && (
              <label className="flex items-center justify-between gap-2 text-[11px] text-zinc-400">
                <span>Like & Sub Position</span>
                <select
                  value={project.settings.subscribeCorner || 'top-right'}
                  onChange={(e) =>
                    onUpdateSettings({
                      subscribeCorner: e.target.value as CustomizationSettings['subscribeCorner'],
                    })
                  }
                  className="rounded bg-zinc-950 border border-zinc-800 px-2 py-1 text-[11px] text-zinc-200"
                >
                  <option value="top-right">Top Right</option>
                  <option value="bottom-right">Bottom Right</option>
                  <option value="top-left">Top Left</option>
                  <option value="bottom-left">Bottom Left</option>
                  <option value="same">Next to Channel Badge</option>
                </select>
              </label>
            )}

            <div className="flex gap-1.5">
              <div className="flex-1 flex items-center gap-1.5 rounded-md bg-zinc-950 border border-zinc-800 px-2 py-1">
                <Link2 className="w-3.5 h-3.5 text-red-400 shrink-0" />
                <input
                  value={logoUrl}
                  onChange={(e) => setLogoUrl(e.target.value)}
                  placeholder="Paste channel logo URL..."
                  className="w-full bg-transparent text-[11px] text-zinc-100 focus:outline-none"
                />
              </div>
              <button
                type="button"
                disabled={logoBusy || !logoUrl.trim()}
                onClick={async () => {
                  setLogoBusy(true);
                  try {
                    await onUseChannelLogoUrl(logoUrl.trim());
                    setLogoUrl('');
                  } finally {
                    setLogoBusy(false);
                  }
                }}
                className="px-2.5 py-1 rounded-md bg-zinc-800 hover:bg-zinc-700 disabled:opacity-40 text-[11px] font-medium text-zinc-100 shrink-0"
              >
                {logoBusy ? <Loader2 className="w-3 h-3 animate-spin" /> : 'Logo Link'}
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
