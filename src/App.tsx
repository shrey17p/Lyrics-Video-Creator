import { useCallback, useEffect, useRef, useState } from 'react';
import { Disc3, FolderOpen, Save, Download, Check } from 'lucide-react';
import {
  AspectRatio,
  CustomizationSettings,
  LyricLine,
  ProjectData,
  ResolutionPreset,
} from './types';
import { DEFAULT_SETTINGS } from './templates';
import { distributeWordsEvenly } from './utils/lyricsParser';
import { sharedAudioAnalyzer } from './utils/audioAnalyzer';
import { ImageCache } from './engine/canvas2dRenderer';
import { SimpleCreatorPanel } from './components/SimpleCreatorPanel';
import { PreviewStage } from './components/PreviewStage';
import { ExportModal } from './components/ExportModal';
import { ProjectManagerModal } from './components/ProjectManagerModal';

function createInitialProjectPayload(
  name = 'My Lyric Video'
): Omit<ProjectData, 'id' | 'createdAt' | 'updatedAt'> {
  const starterLyrics: LyricLine[] = [
    { id: 's1', text: 'Feel the rhythm in the dark', startTime: 0.4, endTime: 3.4 },
    { id: 's2', text: 'Neon echoes start to spark', startTime: 3.5, endTime: 6.8 },
    { id: 's3', text: 'Floating through the midnight air', startTime: 7.0, endTime: 10.4 },
    { id: 's4', text: 'Music playing everywhere', startTime: 10.5, endTime: 14.0 },
  ].map((l) => ({ ...l, words: distributeWordsEvenly(l) }));

  return {
    name,
    templateId: 'apple-scroll',
    aspectRatio: '16:9',
    resolution: '1080p',
    fps: 30,
    audio: null,
    audioDuration: 30,
    images: [],
    activeBackgroundImageId: null,
    albumCoverImageId: null,
    lyrics: starterLyrics,
    timelineItems: [],
    settings: { ...DEFAULT_SETTINGS },
  };
}

export function App() {
  const [project, setProject] = useState<ProjectData | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [volume, setVolume] = useState(0.9);
  const [syncIndex, setSyncIndex] = useState(0);
  const [showExport, setShowExport] = useState(false);
  const [showProjects, setShowProjects] = useState(false);
  const [saveBadge, setSaveBadge] = useState<'saved' | 'saving'>('saved');

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const imageCacheRef = useRef<ImageCache>(new Map());
  const saveTimerRef = useRef<number | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const listRes = await fetch('/api/projects');
        const list = listRes.ok ? await listRes.json() : [];
        if (list.length > 0) {
          const pRes = await fetch(`/api/projects/${list[0].id}`);
          if (pRes.ok) {
            const loaded = await pRes.json();
            setProject({
              ...loaded,
              templateId: 'apple-scroll',
              settings: {
                ...DEFAULT_SETTINGS,
                ...loaded.settings,
                visualizerEnabled: true,
              },
            });
            return;
          }
        }
        const createRes = await fetch('/api/projects', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(createInitialProjectPayload()),
        });
        if (createRes.ok) setProject(await createRes.json());
      } catch (err) {
        console.error('Failed to connect to local server:', err);
      }
    })();
  }, []);

  useEffect(() => {
    if (!project) return;
    for (const imgAsset of project.images) {
      if (!imageCacheRef.current.has(imgAsset.url)) {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.src = imgAsset.url;
        imageCacheRef.current.set(imgAsset.url, img);
      }
    }
  }, [project?.images]);

  useEffect(() => {
    if (!project?.audio?.url) return;
    const url = project.audio.url;
    const timer = window.setTimeout(() => {
      sharedAudioAnalyzer
        .decodeAudioUrl(url)
        .then(({ duration }) => {
          setProject((prev) => (prev ? { ...prev, audioDuration: duration } : prev));
        })
        .catch((e) => console.warn('Audio decode warning:', e));
    }, 250);
    return () => window.clearTimeout(timer);
  }, [project?.audio?.url]);

  const persistProject = useCallback((nextProj: ProjectData) => {
    setSaveBadge('saving');
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(async () => {
      try {
        await fetch(`/api/projects/${nextProj.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(nextProj),
        });
        setSaveBadge('saved');
      } catch {
        setSaveBadge('saved');
      }
    }, 450);
  }, []);

  const updateProject = useCallback(
    (updater: (prev: ProjectData) => ProjectData) => {
      setProject((prev) => {
        if (!prev) return prev;
        const next = updater(prev);
        persistProject(next);
        return next;
      });
    },
    [persistProject]
  );

  useEffect(() => {
    if (!isPlaying) return;
    let raf = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dt = (now - lastTs) / 1000;
      lastTs = now;

      if (audioRef.current && project?.audio) {
        setCurrentTime(audioRef.current.currentTime);
        if (audioRef.current.ended) {
          setIsPlaying(false);
          return;
        }
      } else {
        setCurrentTime((prev) => {
          const dur = project?.audioDuration || 30;
          const next = prev + dt;
          if (next >= dur) {
            setIsPlaying(false);
            return 0;
          }
          return next;
        });
      }
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [isPlaying, project?.audio, project?.audioDuration]);

  const handleTogglePlay = useCallback(async () => {
    if (audioRef.current && project?.audio) {
      sharedAudioAnalyzer.attachAudioElement(audioRef.current);
      await sharedAudioAnalyzer.resumeContext();
      if (isPlaying) {
        audioRef.current.pause();
        setIsPlaying(false);
      } else {
        await audioRef.current.play();
        setIsPlaying(true);
      }
    } else {
      setIsPlaying((p) => !p);
    }
  }, [isPlaying, project?.audio]);

  const handleSeek = useCallback(
    (t: number) => {
      const clamped = Math.max(0, Math.min(project?.audioDuration || 30, t));
      setCurrentTime(clamped);
      if (audioRef.current && project?.audio) {
        audioRef.current.currentTime = clamped;
      }
    },
    [project?.audio, project?.audioDuration]
  );

  const handleStampSyncLine = useCallback(() => {
    if (!project || project.lyrics.length === 0) return;
    const idx = Math.min(syncIndex, project.lyrics.length - 1);
    const stamp = Number(currentTime.toFixed(2));
    updateProject((prev) => {
      const nextLyrics = prev.lyrics.map((ln, i) => {
        if (i === idx) {
          const end = Math.max(stamp + 0.5, ln.endTime > stamp ? ln.endTime : stamp + 3.2);
          const updated = { ...ln, startTime: stamp, endTime: Number(end.toFixed(2)) };
          updated.words = distributeWordsEvenly(updated);
          return updated;
        }
        if (i === idx - 1) {
          const updated = { ...ln, endTime: Number(Math.max(ln.startTime + 0.2, stamp - 0.04).toFixed(2)) };
          updated.words = distributeWordsEvenly(updated);
          return updated;
        }
        return ln;
      });
      return { ...prev, lyrics: nextLyrics };
    });
    setSyncIndex((i) => Math.min(project.lyrics.length - 1, i + 1));
  }, [project, syncIndex, currentTime, updateProject]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.code === 'Space') {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.key === 's' || e.key === 'S') {
        e.preventDefault();
        handleStampSyncLine();
      } else if (e.code === 'ArrowLeft') {
        handleSeek(currentTime - 2);
      } else if (e.code === 'ArrowRight') {
        handleSeek(currentTime + 2);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentTime, handleTogglePlay, handleSeek, handleStampSyncLine]);

  const uploadSingleFile = async (file: File) => {
    if (!project) return null;
    const form = new FormData();
    form.append('files', file);
    const res = await fetch(`/api/projects/${project.id}/media`, { method: 'POST', body: form });
    if (!res.ok) return null;
    const data = await res.json();
    return data.files?.[0] || null;
  };

  const handleUploadAudio = async (file: File) => {
    const asset = await uploadSingleFile(file);
    if (asset) updateProject((prev) => ({ ...prev, audio: asset }));
  };

  const handleUploadCoverImage = async (file: File) => {
    const asset = await uploadSingleFile(file);
    if (asset) {
      updateProject((prev) => ({
        ...prev,
        images: [...prev.images, asset],
        albumCoverImageId: asset.id,
      }));
    }
  };

  const handleUploadBannerImage = async (file: File) => {
    const asset = await uploadSingleFile(file);
    if (asset) {
      updateProject((prev) => ({
        ...prev,
        images: [...prev.images, asset],
        activeBackgroundImageId: asset.id,
      }));
    }
  };

  const handleUploadChannelLogo = async (file: File) => {
    const asset = await uploadSingleFile(file);
    if (asset) {
      updateProject((prev) => ({
        ...prev,
        images: [...prev.images, asset],
        channelLogoImageId: asset.id,
      }));
    }
  };

  const handleCreateProject = async (name: string) => {
    const res = await fetch('/api/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(createInitialProjectPayload(name)),
    });
    if (res.ok) {
      setProject(await res.json());
      setCurrentTime(0);
      setIsPlaying(false);
      setSyncIndex(0);
      setShowProjects(false);
    }
  };

  const handleOpenProject = async (id: string) => {
    const res = await fetch(`/api/projects/${id}`);
    if (res.ok) {
      const loaded = await res.json();
      setProject({ ...loaded, templateId: 'apple-scroll' });
      setCurrentTime(0);
      setIsPlaying(false);
      setSyncIndex(0);
    }
  };

  if (!project) {
    return (
      <div className="h-screen w-screen bg-[#0b0d12] flex items-center justify-center text-zinc-400 text-sm">
        Connecting to local SonicLyric Studio server...
      </div>
    );
  }

  return (
    <div className="h-screen w-screen flex flex-col bg-[#0b0d12] text-zinc-100 overflow-hidden">
      {project.audio && (
        <audio
          ref={(el) => {
            audioRef.current = el;
            if (el) el.volume = volume;
          }}
          src={project.audio.url}
          crossOrigin="anonymous"
        />
      )}

      {/* Clean Header */}
      <header className="h-12 px-4 border-b border-zinc-800 bg-[#0d0f15] flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-violet-500 to-fuchsia-600 flex items-center justify-center">
              <Disc3 className="w-4 h-4 text-white" />
            </div>
            <span className="font-bold text-sm tracking-tight text-white">SonicLyric</span>
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-400 font-medium">LOCAL</span>
          </div>

          <div className="h-4 w-px bg-zinc-800" />

          <button
            onClick={() => setShowProjects(true)}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs text-zinc-200 transition"
          >
            <FolderOpen className="w-3.5 h-3.5 text-violet-400" />
            <span className="max-w-[160px] truncate">{project.name}</span>
          </button>

          <span className="text-[11px] text-zinc-500 flex items-center gap-1">
            {saveBadge === 'saving' ? (
              <>
                <Save className="w-3 h-3 animate-pulse text-amber-400" /> Saving...
              </>
            ) : (
              <>
                <Check className="w-3 h-3 text-emerald-400" /> Saved
              </>
            )}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={project.aspectRatio}
            onChange={(e) => updateProject((p) => ({ ...p, aspectRatio: e.target.value as AspectRatio }))}
            className="rounded bg-zinc-900 border border-zinc-800 px-2 py-1 text-xs text-zinc-200"
          >
            <option value="16:9">16:9 Landscape</option>
            <option value="9:16">9:16 Portrait</option>
            <option value="1:1">1:1 Square</option>
          </select>

          <select
            value={project.resolution}
            onChange={(e) => updateProject((p) => ({ ...p, resolution: e.target.value as ResolutionPreset }))}
            className="rounded bg-zinc-900 border border-zinc-800 px-2 py-1 text-xs text-zinc-200"
          >
            <option value="720p">720p</option>
            <option value="1080p">1080p FHD</option>
            <option value="4k">4K UHD</option>
          </select>

          <select
            value={project.fps}
            onChange={(e) => updateProject((p) => ({ ...p, fps: Number(e.target.value) as 30 | 60 }))}
            className="rounded bg-zinc-900 border border-zinc-800 px-2 py-1 text-xs text-zinc-200"
          >
            <option value={30}>30 FPS</option>
            <option value={60}>60 FPS</option>
          </select>

          <button
            onClick={() => setShowExport(true)}
            className="ml-1 px-4 py-1.5 rounded-md bg-violet-600 hover:bg-violet-500 text-xs font-semibold text-white flex items-center gap-1.5 shadow-lg shadow-violet-600/20 transition"
          >
            <Download className="w-3.5 h-3.5" />
            Export MP4
          </button>
        </div>
      </header>

      <div className="flex-1 flex min-h-0 overflow-hidden">
        <SimpleCreatorPanel
          project={project}
          onSeek={handleSeek}
          onUploadAudio={handleUploadAudio}
          onUploadCoverImage={handleUploadCoverImage}
          onUploadBannerImage={handleUploadBannerImage}
          onUploadChannelLogo={handleUploadChannelLogo}
          onSetLyrics={(lyrics) => updateProject((p) => ({ ...p, lyrics }))}
          onUpdateLyric={(id, patch) =>
            updateProject((p) => ({
              ...p,
              lyrics: p.lyrics.map((l) => (l.id === id ? { ...l, ...patch } : l)),
            }))
          }
          onUpdateSettings={(patch: Partial<CustomizationSettings>) =>
            updateProject((p) => ({ ...p, settings: { ...p.settings, ...patch } }))
          }
          onSetTapSyncIndex={setSyncIndex}
        />

        <PreviewStage
          project={project}
          currentTime={currentTime}
          isPlaying={isPlaying}
          onTogglePlay={handleTogglePlay}
          onSeek={handleSeek}
          imageCache={imageCacheRef.current}
          volume={volume}
          onVolumeChange={(v) => {
            setVolume(v);
            if (audioRef.current) audioRef.current.volume = v;
          }}
          syncIndex={syncIndex}
          onStampSyncLine={handleStampSyncLine}
          onUndoSyncLine={() => setSyncIndex((i) => Math.max(0, i - 1))}
        />
      </div>

      {showExport && (
        <ExportModal
          project={project}
          imageCache={imageCacheRef.current}
          onClose={() => setShowExport(false)}
          onUpdateProjectMeta={(patch) => updateProject((p) => ({ ...p, ...patch }))}
        />
      )}

      {showProjects && (
        <ProjectManagerModal
          currentProjectId={project.id}
          onSelectProject={handleOpenProject}
          onCreateProject={handleCreateProject}
          onClose={() => setShowProjects(false)}
        />
      )}
    </div>
  );
}

export default App;
