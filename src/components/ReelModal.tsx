import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  Smartphone,
  Play,
  Pause,
  Download,
  Loader2,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { FFmpeg } from '@ffmpeg/ffmpeg';
import { fetchFile, toBlobURL } from '@ffmpeg/util';
import { AspectRatio, ProjectData, ResolutionPreset } from '../types';
import { getResolutionDimensions } from '../templates';
import { ImageCache, render2DFrame } from '../engine/canvas2dRenderer';
import { sharedAudioAnalyzer } from '../utils/audioAnalyzer';
import { getStoredMediaBlob, isLocalServerAvailable } from '../utils/storageClient';

interface ReelModalProps {
  project: ProjectData;
  initialTime: number;
  imageCache: ImageCache;
  onClose: () => void;
}

export const ReelModal: React.FC<ReelModalProps> = ({
  project,
  initialTime,
  imageCache,
  onClose,
}) => {
  const fullDuration = Math.max(
    project.audioDuration || 0,
    project.lyrics.reduce((mx, l) => Math.max(mx, l.endTime), 0),
    8
  );

  const initStart = Number(Math.max(0, Math.min(fullDuration - 5, initialTime)).toFixed(1));
  const initEnd = Number(Math.min(fullDuration, initStart + 30).toFixed(1));

  const [startSec, setStartSec] = useState(initStart);
  const [endSec, setEndSec] = useState(initEnd);
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>('9:16');
  const [resolution, setResolution] = useState<ResolutionPreset>('1080p');
  const [fps, setFps] = useState<30 | 60>(30);

  const [isPlaying, setIsPlaying] = useState(false);
  const [previewTime, setPreviewTime] = useState(initStart);

  const [status, setStatus] = useState<'idle' | 'rendering' | 'complete' | 'error'>('idle');
  const [progress, setProgress] = useState(0);
  const [frameInfo, setFrameInfo] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [outputUrl, setOutputUrl] = useState('');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const bgVideoRef = useRef<HTMLVideoElement | null>(null);
  const trimmerRef = useRef<HTMLDivElement | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const cancelFlagRef = useRef(false);
  const [draggingHandle, setDraggingHandle] = useState<'left' | 'right' | 'move' | null>(null);

  const clipStart = Math.max(0, Math.min(fullDuration - 1, startSec));
  const clipEnd = Math.max(clipStart + 1, Math.min(fullDuration, endSec));
  const clipDuration = clipEnd - clipStart;
  const dims = getResolutionDimensions(aspectRatio, resolution);
  const previewScale = Math.min(1, 720 / Math.max(dims.width, dims.height));
  const prevW = Math.round(dims.width * previewScale);
  const prevH = Math.round(dims.height * previewScale);

  const reelProject: ProjectData = {
    ...project,
    aspectRatio,
    resolution,
    fps,
  };

  const fmtMMSS = (sec: number) => {
    const s = Math.max(0, Math.floor(sec));
    return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  };

  // Playback loop bounded to [clipStart, clipEnd]
  useEffect(() => {
    if (!isPlaying) return;
    let raf = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dt = (now - lastTs) / 1000;
      lastTs = now;

      if (audioRef.current && project.audio) {
        const ct = audioRef.current.currentTime;
        if (ct >= clipEnd || audioRef.current.ended) {
          audioRef.current.currentTime = clipStart;
          setPreviewTime(clipStart);
        } else {
          setPreviewTime(ct);
        }
      } else {
        setPreviewTime((prev) => {
          const next = prev + dt;
          return next >= clipEnd ? clipStart : next;
        });
      }
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [isPlaying, clipStart, clipEnd, project.audio]);

  useEffect(() => {
    const vid = bgVideoRef.current;
    if (!vid || !project.backgroundVideo?.url) return;
    vid.play().catch(() => {});
  }, [project.backgroundVideo?.url]);

  // Draw preview canvas whenever previewTime or settings change
  useEffect(() => {
    let rafId = 0;
    const draw = () => {
      if (canvasRef.current) {
        const ctx = canvasRef.current.getContext('2d');
        if (ctx) {
          const audioFrame = sharedAudioAnalyzer.getDeterministicFrame(previewTime, project.settings.visualizerReactivity);
          render2DFrame(ctx, prevW, prevH, previewTime, reelProject, audioFrame, imageCache, bgVideoRef.current);
        }
      }
      if (project.backgroundVideo?.url && !isPlaying) {
        rafId = requestAnimationFrame(draw);
      }
    };
    draw();
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [previewTime, prevW, prevH, project, aspectRatio, resolution, imageCache, isPlaying]);

  const togglePlay = async () => {
    if (audioRef.current && project.audio) {
      if (isPlaying) {
        audioRef.current.pause();
        setIsPlaying(false);
      } else {
        if (audioRef.current.currentTime < clipStart || audioRef.current.currentTime >= clipEnd) {
          audioRef.current.currentTime = clipStart;
          setPreviewTime(clipStart);
        }
        await audioRef.current.play().catch(() => {});
        setIsPlaying(true);
      }
    } else {
      if (!isPlaying && (previewTime < clipStart || previewTime >= clipEnd)) {
        setPreviewTime(clipStart);
      }
      setIsPlaying((p) => !p);
    }
  };

  const seekPreview = (t: number) => {
    const clamped = Math.max(clipStart, Math.min(clipEnd, t));
    setPreviewTime(clamped);
    if (audioRef.current && project.audio) {
      audioRef.current.currentTime = clamped;
    }
  };

  const startTrimDrag = (e: React.MouseEvent, mode: 'left' | 'right' | 'move') => {
    if (status === 'rendering' || !trimmerRef.current) return;
    e.stopPropagation();
    e.preventDefault();
    setDraggingHandle(mode);
    const rect = trimmerRef.current.getBoundingClientRect();
    const startX = e.clientX;
    const origStart = clipStart;
    const origEnd = clipEnd;

    const onMove = (ev: MouseEvent) => {
      const dxSec = ((ev.clientX - startX) / Math.max(1, rect.width)) * fullDuration;
      if (mode === 'left') {
        const ns = Number(Math.max(0, Math.min(origEnd - 1, origStart + dxSec)).toFixed(1));
        setStartSec(ns);
        seekPreview(ns);
      } else if (mode === 'right') {
        const ne = Number(Math.min(fullDuration, Math.max(origStart + 1, origEnd + dxSec)).toFixed(1));
        setEndSec(ne);
        seekPreview(ne);
      } else {
        const span = origEnd - origStart;
        const ns = Number(Math.max(0, Math.min(fullDuration - span, origStart + dxSec)).toFixed(1));
        setStartSec(ns);
        setEndSec(Number((ns + span).toFixed(1)));
        seekPreview(ns);
      }
    };
    const onUp = () => {
      setDraggingHandle(null);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const loadExportBgVideo = async (): Promise<HTMLVideoElement | null> => {
    if (!project.backgroundVideo?.url) return null;
    return new Promise((resolve) => {
      const vid = document.createElement('video');
      vid.src = project.backgroundVideo!.url;
      vid.muted = true;
      vid.crossOrigin = 'anonymous';
      vid.preload = 'auto';
      vid.onloadeddata = () => resolve(vid);
      vid.onerror = () => resolve(null);
    });
  };

  const seekVideoToTime = async (vid: HTMLVideoElement | null, t: number) => {
    if (!vid || !vid.duration || Number.isNaN(vid.duration)) return;
    const target = t % vid.duration;
    if (Math.abs(vid.currentTime - target) < 0.01) return;
    await new Promise<void>((resolve) => {
      const onSeeked = () => {
        vid.removeEventListener('seeked', onSeeked);
        resolve();
      };
      vid.addEventListener('seeked', onSeeked);
      vid.currentTime = target;
    });
  };

  const handleExportReel = async () => {
    if (isPlaying && audioRef.current) {
      audioRef.current.pause();
    }
    setIsPlaying(false);
    cancelFlagRef.current = false;
    setStatus('rendering');
    setProgress(0);
    setErrorMsg('');
    setOutputUrl('');

    const totalFrames = Math.max(1, Math.ceil(clipDuration * fps));
    const offCanvas = document.createElement('canvas');
    offCanvas.width = dims.width;
    offCanvas.height = dims.height;
    const ctx2d = offCanvas.getContext('2d')!;
    const outName = `${project.name.replace(/[^a-zA-Z0-9_-]/g, '_') || 'reel'}_${Math.round(clipStart)}s-${Math.round(clipEnd)}s.mp4`;

    const hasServer = await isLocalServerAvailable();
    if (!hasServer) {
      try {
        setFrameInfo('Loading browser FFmpeg...');
        const ffmpeg = new FFmpeg();
        const baseURL = 'https://unpkg.com/@ffmpeg/core@0.12.6/dist/esm';
        await ffmpeg.load({
          coreURL: await toBlobURL(`${baseURL}/ffmpeg-core.js`, 'text/javascript'),
          wasmURL: await toBlobURL(`${baseURL}/ffmpeg-core.wasm`, 'application/wasm'),
        });

        const bgVideoEl = await loadExportBgVideo();
        for (let f = 0; f < totalFrames; f++) {
          if (cancelFlagRef.current) return;
          const t = clipStart + f / fps;
          await seekVideoToTime(bgVideoEl, t);
          const audioFrame = sharedAudioAnalyzer.getDeterministicFrame(t, project.settings.visualizerReactivity);
          render2DFrame(ctx2d, dims.width, dims.height, t, reelProject, audioFrame, imageCache, bgVideoEl);
          const blob = await new Promise<Blob>((res) => offCanvas.toBlob((b) => res(b!), 'image/jpeg', 0.85));
          await ffmpeg.writeFile(`f_${String(f).padStart(6, '0')}.jpg`, new Uint8Array(await blob.arrayBuffer()));
          if (f % 3 === 0 || f === totalFrames - 1) {
            setProgress(Math.min(75, Math.round(((f + 1) / totalFrames) * 75)));
            setFrameInfo(`Rendering frame ${f + 1} / ${totalFrames}`);
          }
        }

        setFrameInfo('Encoding Reel MP4...');
        const args = ['-framerate', String(fps), '-i', 'f_%06d.jpg'];
        if (project.audio) {
          const audioBlob = sharedAudioAnalyzer.hasActiveAudioFx(project.settings)
            ? await sharedAudioAnalyzer.renderProcessedWavBlob(project.settings)
            : await getStoredMediaBlob(project.audio);
          if (audioBlob) {
            const isWav = sharedAudioAnalyzer.hasActiveAudioFx(project.settings) || project.audio.name.toLowerCase().endsWith('.wav');
            const ext = isWav ? 'wav' : 'mp3';
            await ffmpeg.writeFile(`audio.${ext}`, await fetchFile(audioBlob));
            if (clipStart > 0) args.push('-ss', String(clipStart));
            args.push('-t', String(clipDuration), '-i', `audio.${ext}`, '-c:a', 'aac', '-b:a', '256k', '-shortest');
          }
        }
        args.push('-c:v', 'libx264', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', 'reel.mp4');
        await ffmpeg.exec(args);
        const data = await ffmpeg.readFile('reel.mp4');
        const bytes = data instanceof Uint8Array ? new Uint8Array(data) : new TextEncoder().encode(String(data));
        setOutputUrl(URL.createObjectURL(new Blob([bytes], { type: 'video/mp4' })));
        setProgress(100);
        setStatus('complete');
      } catch (err) {
        setStatus('error');
        setErrorMsg((err as Error).message || 'Reel export failed');
      }
      return;
    }

    // Local Server Fast Pipelined FFmpeg
    let exportAudioFilename = project.audio?.filename || null;
    if (project.audio && sharedAudioAnalyzer.hasActiveAudioFx(project.settings)) {
      setFrameInfo('Applying Audio FX...');
      const fxBlob = await sharedAudioAnalyzer.renderProcessedWavBlob(project.settings);
      if (fxBlob) {
        const form = new FormData();
        form.append('files', new File([fxBlob], `fx_${Date.now()}.wav`, { type: 'audio/wav' }));
        const upRes = await fetch(`/api/projects/${project.id}/media`, { method: 'POST', body: form });
        if (upRes.ok) {
          const upData = await upRes.json();
          if (upData.files?.[0]?.filename) exportAudioFilename = upData.files[0].filename;
        }
      }
    }

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${proto}//${window.location.host}/ws/render`);
    wsRef.current = ws;
    let renderDone = false;
    let inFlight = 0;
    const ackWaiters: (() => void)[] = [];

    const waitForSlot = () =>
      renderDone || ws.readyState !== WebSocket.OPEN || inFlight < 6
        ? Promise.resolve()
        : new Promise<void>((res) => ackWaiters.push(res));

    const waitForReady = () =>
      new Promise<void>((res, rej) => {
        const h = (ev: MessageEvent) => {
          if (typeof ev.data !== 'string') return;
          const m = JSON.parse(ev.data);
          if (m.type === 'ready' || m.type === 'complete') {
            ws.removeEventListener('message', h);
            res();
          } else if (m.type === 'error') {
            ws.removeEventListener('message', h);
            rej(new Error(m.message));
          }
        };
        ws.addEventListener('message', h);
      });

    ws.onmessage = (ev) => {
      if (typeof ev.data !== 'string') return;
      const m = JSON.parse(ev.data);
      if (m.type === 'ack') {
        inFlight = Math.max(0, inFlight - 1);
        ackWaiters.shift()?.();
      } else if (m.type === 'progress') {
        setProgress(m.percent);
        setFrameInfo(`Encoding frame ${m.frame} / ${m.totalFrames}`);
      } else if (m.type === 'complete') {
        renderDone = true;
        while (ackWaiters.length) ackWaiters.shift()?.();
        setProgress(100);
        setOutputUrl(m.url);
        setStatus('complete');
      } else if (m.type === 'error') {
        renderDone = true;
        while (ackWaiters.length) ackWaiters.shift()?.();
        setStatus('error');
        setErrorMsg(m.message);
      }
    };

    ws.onopen = async () => {
      try {
        const ready = waitForReady();
        ws.send(
          JSON.stringify({
            type: 'start',
            projectId: project.id,
            width: dims.width,
            height: dims.height,
            fps,
            totalFrames,
            audioFilename: exportAudioFilename,
            audioStartSec: clipStart,
            audioDurationSec: clipDuration,
            outputFilename: outName,
          })
        );
        await ready;
        const bgVideoEl = await loadExportBgVideo();
        for (let f = 0; f < totalFrames; f++) {
          if (renderDone || ws.readyState !== WebSocket.OPEN || cancelFlagRef.current) break;
          await waitForSlot();
          const t = clipStart + f / fps;
          await seekVideoToTime(bgVideoEl, t);
          const audioFrame = sharedAudioAnalyzer.getDeterministicFrame(t, project.settings.visualizerReactivity);
          render2DFrame(ctx2d, dims.width, dims.height, t, reelProject, audioFrame, imageCache, bgVideoEl);
          const blob = await new Promise<Blob>((res) => offCanvas.toBlob((b) => res(b!), 'image/jpeg', 0.85));
          inFlight += 1;
          ws.send(await blob.arrayBuffer());
          if (f % 4 === 0 || f === totalFrames - 1) {
            setProgress(Math.min(98, Math.round(((f + 1) / totalFrames) * 100)));
            setFrameInfo(`Rendered ${f + 1} / ${totalFrames} frames`);
          }
        }
        ws.send(JSON.stringify({ type: 'finish' }));
      } catch (err) {
        setStatus('error');
        setErrorMsg((err as Error).message);
      }
    };
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      {project.audio && <audio ref={audioRef} src={project.audio.url} crossOrigin="anonymous" className="hidden" />}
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

      <div className="w-full max-w-3xl rounded-2xl border border-zinc-800 bg-[#0f1118] shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-zinc-800 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Smartphone className="w-4 h-4 text-pink-400" />
            <span>Reel Preview & Trimmer</span>
            <span className="text-[11px] font-mono text-zinc-400 ml-1">
              ({fmtMMSS(clipStart)} – {fmtMMSS(clipEnd)} · {clipDuration.toFixed(1)}s)
            </span>
          </div>
          <button
            onClick={() => {
              if (audioRef.current) audioRef.current.pause();
              setIsPlaying(false);
              onClose();
            }}
            disabled={status === 'rendering'}
            className="text-zinc-400 hover:text-white disabled:opacity-40"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body: Live Reel Preview + Visual Blue-Handle Trimmer */}
        <div className="p-5 overflow-y-auto space-y-4">
          {/* Live Preview Stage */}
          <div className="h-[320px] rounded-xl bg-black border border-zinc-800 flex items-center justify-center p-3 overflow-hidden">
            <div
              className="h-full flex items-center justify-center rounded overflow-hidden ring-1 ring-zinc-700"
              style={{ aspectRatio: `${dims.width} / ${dims.height}`, maxWidth: '100%' }}
            >
              <canvas ref={canvasRef} width={prevW} height={prevH} className="w-full h-full object-contain" />
            </div>
          </div>

          {/* Reel Transport Controls */}
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={togglePlay}
              className="px-4 py-1.5 rounded-lg bg-white hover:bg-zinc-200 text-black text-xs font-semibold flex items-center gap-1.5"
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              {isPlaying ? 'Pause Preview' : 'Play Selected Part'}
            </button>

            <div className="text-xs font-mono text-zinc-300">
              <span className="text-blue-400">{fmtMMSS(previewTime)}</span>
              <span className="text-zinc-600"> / {fmtMMSS(clipEnd)}</span>
            </div>

            <div className="flex items-center gap-2 text-xs">
              <select
                value={aspectRatio}
                onChange={(e) => setAspectRatio(e.target.value as AspectRatio)}
                className="rounded bg-zinc-900 border border-zinc-800 px-2 py-1 text-zinc-200"
              >
                <option value="9:16">9:16 Reel</option>
                <option value="1:1">1:1 Square</option>
                <option value="16:9">16:9 Wide</option>
              </select>
              <select
                value={resolution}
                onChange={(e) => setResolution(e.target.value as ResolutionPreset)}
                className="rounded bg-zinc-900 border border-zinc-800 px-2 py-1 text-zinc-200"
              >
                <option value="720p">720p</option>
                <option value="1080p">1080p</option>
              </select>
              <select
                value={fps}
                onChange={(e) => setFps(Number(e.target.value) as 30 | 60)}
                className="rounded bg-zinc-900 border border-zinc-800 px-2 py-1 text-zinc-200"
              >
                <option value={30}>30 FPS</option>
                <option value={60}>60 FPS</option>
              </select>
            </div>
          </div>

          {/* Visual Blue-Handle Trimmer */}
          <div className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-zinc-300 font-medium">Drag Blue Handles to Select Part</span>
              <button
                type="button"
                onClick={() => {
                  const s = Number(Math.max(0, initialTime).toFixed(1));
                  const e = Number(Math.min(fullDuration, s + 30).toFixed(1));
                  setStartSec(s);
                  setEndSec(e);
                  seekPreview(s);
                }}
                className="px-2 py-0.5 rounded bg-blue-600/25 hover:bg-blue-600/40 text-blue-300 text-[10px] font-medium"
              >
                30s from Playhead
              </button>
            </div>

            <div className="pt-6 pb-1 select-none">
              <div
                ref={trimmerRef}
                className="relative h-12 rounded-md bg-zinc-900 border border-zinc-800 flex items-center px-1"
              >
                <div className="w-full h-7 flex items-center gap-[2px] opacity-35 pointer-events-none">
                  {Array.from({ length: 56 }).map((_, idx) => {
                    const hPct = 28 + Math.round(Math.abs(Math.sin(idx * 1.37)) * 68);
                    return <div key={idx} className="flex-1 bg-zinc-400 rounded-full" style={{ height: `${hPct}%` }} />;
                  })}
                </div>

                <div
                  onMouseDown={(e) => startTrimDrag(e, 'move')}
                  style={{
                    left: `${(clipStart / fullDuration) * 100}%`,
                    width: `${Math.max(4, ((clipEnd - clipStart) / fullDuration) * 100)}%`,
                  }}
                  className="absolute top-0 bottom-0 bg-blue-500/20 border-y-[3px] border-blue-500 cursor-grab active:cursor-grabbing flex items-center justify-between"
                >
                  <div
                    className="absolute -top-7 px-2 py-0.5 rounded bg-zinc-900 border border-zinc-700 text-[10px] font-mono text-white shadow-lg whitespace-nowrap pointer-events-none"
                    style={{
                      left: draggingHandle === 'right' ? 'auto' : '0',
                      right: draggingHandle === 'right' ? '0' : 'auto',
                    }}
                  >
                    {draggingHandle === 'right' ? fmtMMSS(clipEnd) : `${fmtMMSS(clipStart)} – ${fmtMMSS(clipEnd)}`}
                  </div>

                  <div
                    onMouseDown={(e) => startTrimDrag(e, 'left')}
                    className="w-3.5 h-full bg-blue-500 hover:bg-blue-400 rounded-l cursor-ew-resize flex items-center justify-center gap-[2px] -ml-[2px]"
                  >
                    <span className="w-[1.5px] h-4 bg-white/90 rounded-full" />
                    <span className="w-[1.5px] h-4 bg-white/90 rounded-full" />
                  </div>

                  <div
                    onMouseDown={(e) => startTrimDrag(e, 'right')}
                    className="w-3.5 h-full bg-blue-500 hover:bg-blue-400 rounded-r cursor-ew-resize flex items-center justify-center gap-[2px] -mr-[2px]"
                  >
                    <span className="w-[1.5px] h-4 bg-white/90 rounded-full" />
                    <span className="w-[1.5px] h-4 bg-white/90 rounded-full" />
                  </div>
                </div>
              </div>
            </div>
          </div>

          {status === 'rendering' && (
            <div className="space-y-2 text-xs">
              <div className="flex justify-between text-zinc-300">
                <span className="flex items-center gap-1.5">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-pink-400" />
                  {frameInfo}
                </span>
                <span className="font-mono text-pink-300">{progress}%</span>
              </div>
              <div className="h-2 rounded-full bg-zinc-800 overflow-hidden">
                <div className="h-full bg-pink-500 transition-all" style={{ width: `${progress}%` }} />
              </div>
            </div>
          )}

          {status === 'error' && (
            <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/40 text-red-300 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {status === 'complete' && (
            <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/40 text-emerald-300 text-xs flex items-center justify-between">
              <span className="flex items-center gap-2 font-semibold">
                <CheckCircle2 className="w-4 h-4" />
                Reel MP4 Ready!
              </span>
              <a
                href={outputUrl}
                download={`${project.name || 'reel'}.mp4`}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-medium"
              >
                <Download className="w-3.5 h-3.5" />
                Save Reel MP4
              </a>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-zinc-800 bg-[#0b0d13] flex justify-end gap-2 shrink-0">
          {status === 'rendering' ? (
            <button
              onClick={() => {
                cancelFlagRef.current = true;
                wsRef.current?.close();
                setStatus('idle');
              }}
              className="px-4 py-1.5 rounded bg-red-600 text-xs font-medium text-white"
            >
              Cancel
            </button>
          ) : (
            <>
              <button onClick={onClose} className="px-4 py-1.5 rounded bg-zinc-800 hover:bg-zinc-700 text-xs text-zinc-200">
                Close
              </button>
              <button
                onClick={handleExportReel}
                className="px-4 py-1.5 rounded bg-pink-600 hover:bg-pink-500 text-xs font-semibold text-white flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                Export Reel MP4
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
