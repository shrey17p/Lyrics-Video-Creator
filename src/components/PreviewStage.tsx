import React, { useEffect, useRef, useState } from 'react';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  Sparkles,
  CheckCircle2,
  Undo2,
} from 'lucide-react';
import { ProjectData } from '../types';
import { getResolutionDimensions } from '../templates';
import { render2DFrame, ImageCache } from '../engine/canvas2dRenderer';
import { sharedAudioAnalyzer } from '../utils/audioAnalyzer';
import { formatTimecode } from '../utils/lyricsParser';

interface PreviewStageProps {
  project: ProjectData;
  currentTime: number;
  isPlaying: boolean;
  onTogglePlay: () => void;
  onSeek: (t: number) => void;
  imageCache: ImageCache;
  volume: number;
  onVolumeChange: (v: number) => void;
  syncIndex: number;
  onStampSyncLine: () => void;
  onUndoSyncLine: () => void;
  onSkipSyncLine: () => void;
}

export const PreviewStage: React.FC<PreviewStageProps> = ({
  project,
  currentTime,
  isPlaying,
  onTogglePlay,
  onSeek,
  imageCache,
  volume,
  onVolumeChange,
  syncIndex,
  onStampSyncLine,
  onUndoSyncLine,
  onSkipSyncLine,
}) => {
  const canvas2dRef = useRef<HTMLCanvasElement | null>(null);
  const bgVideoRef = useRef<HTMLVideoElement | null>(null);
  const [muted, setMuted] = useState(false);
  const latestTimeRef = useRef(currentTime);
  const latestProjectRef = useRef(project);
  latestTimeRef.current = currentTime;
  latestProjectRef.current = project;

  const dims = getResolutionDimensions(project.aspectRatio, project.resolution);
  const previewScale = Math.min(1, 960 / Math.max(dims.width, dims.height));
  const previewW = Math.round(dims.width * previewScale);
  const previewH = Math.round(dims.height * previewScale);

  const nextLine = project.lyrics[Math.min(syncIndex, Math.max(0, project.lyrics.length - 1))];

  useEffect(() => {
    const vid = bgVideoRef.current;
    if (!vid || !project.backgroundVideo?.url) return;
    vid.play().catch(() => {});
  }, [project.backgroundVideo?.url]);

  useEffect(() => {
    let rafId = 0;
    const renderFrame = () => {
      const t = latestTimeRef.current;
      const proj = latestProjectRef.current;
      const audioFrame = isPlaying
        ? sharedAudioAnalyzer.getLiveFrame(proj.settings.visualizerReactivity)
        : sharedAudioAnalyzer.getDeterministicFrame(t, proj.settings.visualizerReactivity);

      if (canvas2dRef.current) {
        const ctx = canvas2dRef.current.getContext('2d');
        if (ctx) {
          render2DFrame(ctx, previewW, previewH, t, proj, audioFrame, imageCache, bgVideoRef.current);
        }
      }
      if (isPlaying || Boolean(proj.backgroundVideo?.url)) {
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    renderFrame();
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [project, currentTime, isPlaying, previewW, previewH, imageCache]);

  return (
    <div className="flex-1 flex flex-col bg-[#08090d] min-w-0 min-h-0">
      {/* Top Stage Info Bar */}
      <div className="h-9 px-4 border-b border-zinc-800/80 flex items-center justify-between text-xs text-zinc-400 bg-[#0d0f15]">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-violet-500/15 text-violet-300 font-medium">
            <Sparkles className="w-3 h-3" />
            Streaming Lyrics Preview
          </span>
        </div>
        <div className="flex items-center gap-3 font-mono text-[11px] text-zinc-500">
          <span>{project.aspectRatio}</span>
          <span>
            {dims.width}×{dims.height}
          </span>
          <span>{project.fps} FPS</span>
        </div>
      </div>

      {/* Canvas Viewport */}
      <div className="flex-1 flex items-center justify-center p-4 overflow-hidden relative bg-[radial-gradient(circle_at_center,_#141622_0%,_#07080c_100%)]">
        <div
          className="relative shadow-2xl shadow-black/80 ring-1 ring-zinc-700/60 rounded overflow-hidden bg-black flex items-center justify-center"
          style={{
            aspectRatio: `${dims.width} / ${dims.height}`,
            maxHeight: '100%',
            maxWidth: '100%',
            height: project.aspectRatio === '9:16' ? '100%' : 'auto',
            width: project.aspectRatio === '9:16' ? 'auto' : '100%',
          }}
        >
          <canvas ref={canvas2dRef} width={previewW} height={previewH} className="w-full h-full object-contain block" />
          {project.backgroundVideo?.url && (
            <video
              ref={bgVideoRef}
              src={project.backgroundVideo.url}
              loop
              muted
              autoPlay
              playsInline
              crossOrigin="anonymous"
              className="hidden"
            />
          )}
        </div>
      </div>

      {/* Transport + Click-to-Sync Bar */}
      <div className="px-4 py-2.5 border-t border-zinc-800/80 bg-[#0d0f15] flex flex-col gap-2">
        <input
          type="range"
          min={0}
          max={Math.max(1, project.audioDuration || 30)}
          step={0.05}
          value={currentTime}
          onChange={(e) => onSeek(parseFloat(e.target.value))}
          className="w-full h-1.5 bg-zinc-800 rounded-lg cursor-pointer accent-violet-500"
        />

        <div className="flex items-center justify-between gap-3">
          {/* Timecode + Playback */}
          <div className="flex items-center gap-2">
            <button
              onClick={() => onSeek(Math.max(0, currentTime - 5))}
              className="p-1.5 rounded-md text-zinc-400 hover:text-white hover:bg-zinc-800 transition"
              title="Back 5s"
            >
              <SkipBack className="w-4 h-4" />
            </button>
            <button
              onClick={onTogglePlay}
              className="w-9 h-9 rounded-full bg-violet-600 hover:bg-violet-500 text-white flex items-center justify-center shadow-lg shadow-violet-600/25 transition"
              title="Play / Pause"
            >
              {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
            </button>
            <button
              onClick={() => onSeek(Math.min(project.audioDuration || 60, currentTime + 5))}
              className="p-1.5 rounded-md text-zinc-400 hover:text-white hover:bg-zinc-800 transition"
              title="Forward 5s"
            >
              <SkipForward className="w-4 h-4" />
            </button>
            <div className="font-mono text-xs text-zinc-300 ml-1">
              <span className="text-violet-400 font-semibold">{formatTimecode(currentTime)}</span>
              <span className="text-zinc-600"> / </span>
              <span className="text-zinc-500">{formatTimecode(project.audioDuration || 0)}</span>
            </div>
          </div>

          {/* Clickable Manual Sync Button right on the bar */}
          {project.lyrics.length > 0 && (
            <div className="flex items-center gap-1.5 max-w-[440px]">
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onUndoSyncLine();
                }}
                disabled={syncIndex <= 0}
                className="p-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 disabled:opacity-35 text-zinc-200 transition"
                title="Previous line"
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onStampSyncLine();
                }}
                className="px-3.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-semibold text-xs flex items-center gap-2 shadow-md shadow-amber-500/20 transition truncate max-w-[340px]"
                title="Click here (or press S) as the song plays to sync the next lyric line!"
              >
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">
                  Sync #{syncIndex + 1}: {nextLine?.text || 'Done'}
                </span>
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onSkipSyncLine();
                }}
                disabled={syncIndex >= project.lyrics.length - 1}
                className="px-2 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 disabled:opacity-35 text-[11px] text-zinc-200 transition"
                title="Skip to next line without stamping"
              >
                Next →
              </button>
            </div>
          )}

          {/* Volume */}
          <div className="flex items-center gap-2 justify-end">
            <button
              onClick={() => {
                const nextMuted = !muted;
                setMuted(nextMuted);
                onVolumeChange(nextMuted ? 0 : 0.9);
              }}
              className="p-1 text-zinc-400 hover:text-white"
            >
              {muted || volume === 0 ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={volume}
              onChange={(e) => {
                const v = parseFloat(e.target.value);
                setMuted(v === 0);
                onVolumeChange(v);
              }}
              className="w-20 h-1 bg-zinc-700 rounded-lg cursor-pointer"
            />
          </div>
        </div>
      </div>
    </div>
  );
};
