import { useCallback, useEffect, useRef, useState } from 'react';
import { Disc3, FolderOpen, Save, Download, Check, ArrowLeft, Smartphone } from 'lucide-react';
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
import {
  createProject,
  importFromYouTube,
  importYouTubeBgClip,
  loadProject,
  saveImageFromUrl,
  saveMediaFile,
  saveProject,
} from './utils/storageClient';
import { LandingPage } from './components/LandingPage';
import { ProjectsDashboard } from './components/ProjectsDashboard';
import { SimpleCreatorPanel } from './components/SimpleCreatorPanel';
import { PreviewStage } from './components/PreviewStage';
import { ExportModal } from './components/ExportModal';
import { ReelModal } from './components/ReelModal';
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
  const [view, setView] = useState<'landing' | 'dashboard' | 'studio'>('landing');
  const [project, setProject] = useState<ProjectData | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [volume, setVolume] = useState(0.9);
  const [syncIndex, setSyncIndex] = useState(0);
  const [showExport, setShowExport] = useState(false);
  const [showReel, setShowReel] = useState(false);
  const [showProjects, setShowProjects] = useState(false);
  const [saveBadge, setSaveBadge] = useState<'saved' | 'saving'>('saved');

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const imageCacheRef = useRef<ImageCache>(new Map());
  const saveTimerRef = useRef<number | null>(null);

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
        await saveProject(nextProj);
      } finally {
        setSaveBadge('saved');
      }
    }, 400);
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

  useEffect(() => {
    if (!project) return;
    sharedAudioAnalyzer.applyAudioFx(audioRef.current, project.settings);
  }, [
    project?.settings.audioEffect,
    project?.settings.audioSpeed,
    project?.settings.audioBassBoost,
    project?.settings.audioReverb,
    project?.settings.audioPanSpeed,
    project?.settings.audioLowPass,
  ]);

  const handleTogglePlay = useCallback(async () => {
    if (audioRef.current && project?.audio) {
      sharedAudioAnalyzer.attachAudioElement(audioRef.current);
      sharedAudioAnalyzer.applyAudioFx(audioRef.current, project.settings);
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
  }, [isPlaying, project?.audio, project?.settings]);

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
    if (view !== 'studio') return;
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
  }, [view, currentTime, handleTogglePlay, handleSeek, handleStampSyncLine]);

  const handleUploadAudio = async (file: File) => {
    if (!project) return;
    const asset = await saveMediaFile(project.id, file);
    if (asset) updateProject((prev) => ({ ...prev, audio: asset }));
  };

  const handleUploadCoverImage = async (file: File) => {
    if (!project) return;
    const asset = await saveMediaFile(project.id, file);
    if (asset) {
      updateProject((prev) => ({
        ...prev,
        images: [...prev.images, asset],
        albumCoverImageId: asset.id,
      }));
    }
  };

  const handleUploadBannerImage = async (file: File) => {
    if (!project) return;
    const asset = await saveMediaFile(project.id, file);
    if (asset) {
      updateProject((prev) => ({
        ...prev,
        images: [...prev.images, asset],
        activeBackgroundImageId: asset.id,
      }));
    }
  };

  const handleUploadChannelLogo = async (file: File) => {
    if (!project) return;
    const asset = await saveMediaFile(project.id, file);
    if (asset) {
      updateProject((prev) => ({
        ...prev,
        images: [...prev.images, asset],
        channelLogoImageId: asset.id,
      }));
    }
  };

  const handleUseChannelLogoUrl = async (url: string) => {
    if (!project) return;
    const asset = await saveImageFromUrl(project.id, url);
    updateProject((prev) => ({
      ...prev,
      images: [...prev.images, asset],
      channelLogoImageId: asset.id,
    }));
  };

  const handleUseCoverUrl = async (url: string) => {
    if (!project) return;
    const asset = await saveImageFromUrl(project.id, url);
    updateProject((prev) => ({
      ...prev,
      images: [...prev.images, asset],
      albumCoverImageId: asset.id,
    }));
  };

  const handleUseBannerUrl = async (url: string) => {
    if (!project) return;
    const asset = await saveImageFromUrl(project.id, url);
    updateProject((prev) => ({
      ...prev,
      images: [...prev.images, asset],
      activeBackgroundImageId: asset.id,
    }));
  };

  const handleImportYouTube = async (url: string) => {
    if (!project) return;
    const data = await importFromYouTube(project.id, url);
    const importedLyrics: LyricLine[] = (data.lyrics || []).map((ln) => ({
      ...ln,
      words: distributeWordsEvenly(ln),
    }));
    updateProject((prev) => ({
      ...prev,
      audio: data.audio,
      lyrics: importedLyrics.length > 0 ? importedLyrics : prev.lyrics,
      settings: {
        ...prev.settings,
        songTitle: data.title || prev.settings.songTitle,
      },
    }));
  };

  const handleImportYouTubeBg = async (
    url: string,
    loopClip: boolean,
    startSec: number,
    durationSec: number,
    boomerang: boolean
  ) => {
    if (!project) return;
    const videoAsset = await importYouTubeBgClip(project.id, url, loopClip, startSec, durationSec, boomerang);
    updateProject((prev) => ({ ...prev, backgroundVideo: videoAsset }));
  };

  const handleCreateProject = async (name = 'My Lyric Video') => {
    const created = await createProject(createInitialProjectPayload(name));
    setProject(created);
    setCurrentTime(0);
    setIsPlaying(false);
    setSyncIndex(0);
    setShowProjects(false);
    setView('studio');
  };

  const handleOpenProject = async (id: string) => {
    const loaded = await loadProject(id);
    if (loaded) {
      setProject({
        ...loaded,
        templateId: loaded.templateId || 'apple-scroll',
        settings: {
          ...DEFAULT_SETTINGS,
          ...loaded.settings,
          visualizerEnabled: loaded.settings?.visualizerEnabled ?? true,
        },
      });
      setCurrentTime(0);
      setIsPlaying(false);
      setSyncIndex(0);
      setView('studio');
    }
  };

  if (view === 'landing') {
    return (
      <LandingPage
        onOpenDashboard={() => setView('dashboard')}
        onCreateNew={() => handleCreateProject('My Lyric Video')}
      />
    );
  }

  if (view === 'dashboard' || !project) {
    return (
      <ProjectsDashboard
        onBackHome={() => setView('landing')}
        onOpenProject={handleOpenProject}
        onCreateProject={handleCreateProject}
      />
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
          <button
            onClick={() => {
              if (isPlaying && audioRef.current) audioRef.current.pause();
              setIsPlaying(false);
              setView('dashboard');
            }}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs text-zinc-300 hover:text-white transition"
            title="Back to Projects Dashboard"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Projects</span>
          </button>

          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded-md bg-gradient-to-br from-violet-500 to-fuchsia-600 flex items-center justify-center">
              <Disc3 className="w-3.5 h-3.5 text-white" />
            </div>
            <input
              value={project.name}
              onChange={(e) => updateProject((p) => ({ ...p, name: e.target.value }))}
              className="bg-transparent font-semibold text-xs text-white focus:outline-none border-b border-transparent focus:border-violet-500 max-w-[160px]"
            />
          </div>

          <button
            onClick={() => setShowProjects(true)}
            className="p-1.5 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300"
            title="Switch Project"
          >
            <FolderOpen className="w-3.5 h-3.5 text-violet-400" />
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
            onClick={() => {
              if (isPlaying && audioRef.current) audioRef.current.pause();
              setIsPlaying(false);
              setShowReel(true);
            }}
            className="ml-1 px-3.5 py-1.5 rounded-md bg-pink-600 hover:bg-pink-500 text-xs font-semibold text-white flex items-center gap-1.5 shadow-lg shadow-pink-600/20 transition"
          >
            <Smartphone className="w-3.5 h-3.5" />
            Reel Preview
          </button>

          <button
            onClick={() => setShowExport(true)}
            className="px-4 py-1.5 rounded-md bg-violet-600 hover:bg-violet-500 text-xs font-semibold text-white flex items-center gap-1.5 shadow-lg shadow-violet-600/20 transition"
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
          onUseCoverUrl={handleUseCoverUrl}
          onUseBannerUrl={handleUseBannerUrl}
          onRemoveCoverImage={() => updateProject((p) => ({ ...p, albumCoverImageId: null }))}
          onRemoveBannerImage={() => updateProject((p) => ({ ...p, activeBackgroundImageId: null }))}
          onImportYouTube={handleImportYouTube}
          onImportYouTubeBg={handleImportYouTubeBg}
          onRemoveBgVideo={() => updateProject((p) => ({ ...p, backgroundVideo: null }))}
          onUploadChannelLogo={handleUploadChannelLogo}
          onUseChannelLogoUrl={handleUseChannelLogoUrl}
          onRemoveChannelLogo={() => updateProject((p) => ({ ...p, channelLogoImageId: null }))}
          onSetLyrics={(lyrics) => updateProject((p) => ({ ...p, lyrics }))}
          onUpdateLyric={(id, patch) =>
            updateProject((p) => ({
              ...p,
              lyrics: p.lyrics.map((l) => (l.id === id ? { ...l, ...patch } : l)),
            }))
          }
          onSelectTemplate={(templateId) => updateProject((p) => ({ ...p, templateId }))}
          onUpdateSettings={(patch: Partial<CustomizationSettings>) =>
            updateProject((p) => ({ ...p, settings: { ...p.settings, ...patch } }))
          }
          syncIndex={syncIndex}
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
          onSkipSyncLine={() => setSyncIndex((i) => Math.min((project?.lyrics.length || 1) - 1, i + 1))}
        />
      </div>

      {showReel && (
        <ReelModal
          project={project}
          initialTime={currentTime}
          imageCache={imageCacheRef.current}
          onClose={() => setShowReel(false)}
        />
      )}

      {showExport && (
        <ExportModal
          project={project}
          currentTime={currentTime}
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
