import React, { useRef, useState } from 'react';
import { X, Film, Download, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';
import { FFmpeg } from '@ffmpeg/ffmpeg';
import { fetchFile, toBlobURL } from '@ffmpeg/util';
import { AspectRatio, ProjectData, ResolutionPreset } from '../types';
import { VIDEO_TEMPLATES, getResolutionDimensions } from '../templates';
import { ImageCache, render2DFrame } from '../engine/canvas2dRenderer';
import { Three3DRenderer } from '../engine/three3dRenderer';
import { sharedAudioAnalyzer } from '../utils/audioAnalyzer';
import { getStoredMediaBlob, isLocalServerAvailable } from '../utils/storageClient';

interface ExportModalProps {
  project: ProjectData;
  currentTime?: number;
  imageCache: ImageCache;
  onClose: () => void;
  onUpdateProjectMeta: (patch: Partial<ProjectData>) => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  project,
  currentTime = 0,
  imageCache,
  onClose,
  onUpdateProjectMeta,
}) => {
  const fullDuration = Math.max(
    project.audioDuration || 0,
    project.lyrics.reduce((mx, l) => Math.max(mx, l.endTime), 0),
    8
  );

  const [status, setStatus] = useState<'idle' | 'rendering' | 'complete' | 'error'>('idle');
  const [progress, setProgress] = useState(0);
  const [frameInfo, setFrameInfo] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [outputUrl, setOutputUrl] = useState('');
  const [startSec, setStartSec] = useState(0);
  const [endSec, setEndSec] = useState(Number(fullDuration.toFixed(1)));
  const [outputFilename, setOutputFilename] = useState(
    `${project.name.replace(/[^a-zA-Z0-9_-]/g, '_') || 'lyric_video'}.mp4`
  );
  const wsRef = useRef<WebSocket | null>(null);
  const cancelFlagRef = useRef(false);
  const trimmerRef = useRef<HTMLDivElement | null>(null);
  const [draggingHandle, setDraggingHandle] = useState<'left' | 'right' | 'move' | null>(null);

  const fmtMMSS = (sec: number) => {
    const s = Math.max(0, Math.floor(sec));
    return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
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
        setStartSec(Number(Math.max(0, Math.min(origEnd - 1, origStart + dxSec)).toFixed(1)));
      } else if (mode === 'right') {
        setEndSec(Number(Math.min(fullDuration, Math.max(origStart + 1, origEnd + dxSec)).toFixed(1)));
      } else {
        const span = origEnd - origStart;
        const ns = Math.max(0, Math.min(fullDuration - span, origStart + dxSec));
        setStartSec(Number(ns.toFixed(1)));
        setEndSec(Number((ns + span).toFixed(1)));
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

  const dims = getResolutionDimensions(project.aspectRatio, project.resolution);
  const clipStart = Math.max(0, Math.min(fullDuration - 0.5, startSec));
  const clipEnd = Math.max(clipStart + 0.5, Math.min(fullDuration, endSec));
  const duration = clipEnd - clipStart;
  const totalFrames = Math.max(1, Math.ceil(duration * project.fps));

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

  const renderInBrowserWasm = async () => {
    setFrameInfo('Loading browser FFmpeg engine (first time may take ~10s)...');
    const ffmpeg = new FFmpeg();
    const baseURL = 'https://unpkg.com/@ffmpeg/core@0.12.6/dist/esm';
    await ffmpeg.load({
      coreURL: await toBlobURL(`${baseURL}/ffmpeg-core.js`, 'text/javascript'),
      wasmURL: await toBlobURL(`${baseURL}/ffmpeg-core.wasm`, 'application/wasm'),
    });

    const activeTemplate = VIDEO_TEMPLATES.find((t) => t.id === project.templateId) || VIDEO_TEMPLATES[0];
    const is3D = activeTemplate.engine === '3d';
    const offCanvas = document.createElement('canvas');
    offCanvas.width = dims.width;
    offCanvas.height = dims.height;

    const threeRenderer = is3D ? new Three3DRenderer(offCanvas) : null;
    const ctx2d = !is3D ? offCanvas.getContext('2d')! : null;
    const bgVideoEl = await loadExportBgVideo();

    try {
      for (let f = 0; f < totalFrames; f++) {
        if (cancelFlagRef.current) {
          threeRenderer?.dispose();
          setStatus('idle');
          return;
        }
        const t = clipStart + f / project.fps;
        await seekVideoToTime(bgVideoEl, t);
        const audioFrame = sharedAudioAnalyzer.getDeterministicFrame(t, project.settings.visualizerReactivity);
        if (is3D && threeRenderer) {
          threeRenderer.render(dims.width, dims.height, t, project, audioFrame);
        } else if (ctx2d) {
          render2DFrame(ctx2d, dims.width, dims.height, t, project, audioFrame, imageCache, bgVideoEl);
        }

        const blob = await new Promise<Blob>((res) => offCanvas.toBlob((b) => res(b!), 'image/jpeg', 0.9));
        const buf = new Uint8Array(await blob.arrayBuffer());
        const name = `f_${String(f).padStart(6, '0')}.jpg`;
        await ffmpeg.writeFile(name, buf);

        if (f % 3 === 0 || f === totalFrames - 1) {
          setProgress(Math.min(75, Math.round(((f + 1) / totalFrames) * 75)));
          setFrameInfo(`Rendering frame ${f + 1} / ${totalFrames}`);
        }
      }

      setFrameInfo('Encoding MP4 in browser...');
      const args = ['-framerate', String(project.fps), '-i', 'f_%06d.jpg'];

      if (project.audio) {
        const audioBlob = sharedAudioAnalyzer.hasActiveAudioFx(project.settings)
          ? await sharedAudioAnalyzer.renderProcessedWavBlob(project.settings)
          : await getStoredMediaBlob(project.audio);
        if (audioBlob) {
          const isProcessedWav = sharedAudioAnalyzer.hasActiveAudioFx(project.settings);
          const ext = isProcessedWav ? 'wav' : project.audio.name.toLowerCase().endsWith('.wav') ? 'wav' : 'mp3';
          await ffmpeg.writeFile(`audio.${ext}`, await fetchFile(audioBlob));
          if (clipStart > 0) args.push('-ss', String(clipStart));
          args.push('-t', String(duration), '-i', `audio.${ext}`, '-c:a', 'aac', '-b:a', '256k', '-shortest');
        }
      }

      args.push('-c:v', 'libx264', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', 'out.mp4');

      ffmpeg.on('progress', ({ progress: p }) => {
        setProgress(75 + Math.min(24, Math.round(p * 24)));
      });

      await ffmpeg.exec(args);
      const data = await ffmpeg.readFile('out.mp4');
      const rawBytes = data instanceof Uint8Array ? new Uint8Array(data) : new TextEncoder().encode(String(data));
      const outBlob = new Blob([rawBytes], { type: 'video/mp4' });
      const url = URL.createObjectURL(outBlob);

      setProgress(100);
      setOutputUrl(url);
      setStatus('complete');
      threeRenderer?.dispose();
    } catch (err) {
      threeRenderer?.dispose();
      setStatus('error');
      setErrorMsg((err as Error).message || 'Browser MP4 export failed');
    }
  };

  const startLocalRender = async () => {
    cancelFlagRef.current = false;
    setStatus('rendering');
    setProgress(0);
    setErrorMsg('');
    setOutputUrl('');

    const hasServer = await isLocalServerAvailable();
    if (!hasServer) {
      await renderInBrowserWasm();
      return;
    }

    // If Audio FX are active in local server mode, pre-render processed WAV and upload once
    let exportAudioFilename = project.audio?.filename || null;
    if (project.audio && sharedAudioAnalyzer.hasActiveAudioFx(project.settings)) {
      setFrameInfo('Applying Audio FX (8D/3D/Bass/Reverb)...');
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

    const activeTemplate = VIDEO_TEMPLATES.find((t) => t.id === project.templateId) || VIDEO_TEMPLATES[0];
    const is3D = activeTemplate.engine === '3d';

    const offCanvas = document.createElement('canvas');
    offCanvas.width = dims.width;
    offCanvas.height = dims.height;

    let threeRenderer: Three3DRenderer | null = null;
    if (is3D) {
      threeRenderer = new Three3DRenderer(offCanvas);
    }
    const ctx2d = !is3D ? offCanvas.getContext('2d')! : null;
    const bgVideoEl = await loadExportBgVideo();

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${proto}//${window.location.host}/ws/render`);
    wsRef.current = ws;

    let renderDone = false;
    let inFlight = 0;
    const MAX_IN_FLIGHT = 6;
    const ackWaiters: (() => void)[] = [];

    const waitForSlot = () => {
      if (renderDone || ws.readyState !== WebSocket.OPEN || inFlight < MAX_IN_FLIGHT) {
        return Promise.resolve();
      }
      return new Promise<void>((resolve) => {
        ackWaiters.push(resolve);
      });
    };

    const waitForReady = () =>
      new Promise<void>((resolve, reject) => {
        const handler = (ev: MessageEvent) => {
          if (typeof ev.data !== 'string') return;
          const msg = JSON.parse(ev.data);
          if (msg.type === 'ready' || msg.type === 'complete') {
            ws.removeEventListener('message', handler);
            resolve();
          } else if (msg.type === 'error') {
            ws.removeEventListener('message', handler);
            reject(new Error(msg.message));
          }
        };
        ws.addEventListener('message', handler);
      });

    ws.onmessage = (ev) => {
      if (typeof ev.data !== 'string') return;
      const msg = JSON.parse(ev.data);
      if (msg.type === 'ack') {
        inFlight = Math.max(0, inFlight - 1);
        const next = ackWaiters.shift();
        if (next) next();
      } else if (msg.type === 'progress') {
        setProgress(msg.percent);
        setFrameInfo(`Encoding frame ${msg.frame} / ${msg.totalFrames}`);
      } else if (msg.type === 'complete') {
        renderDone = true;
        while (ackWaiters.length) ackWaiters.shift()?.();
        setProgress(100);
        setStatus('complete');
        setOutputUrl(msg.url);
        threeRenderer?.dispose();
      } else if (msg.type === 'error') {
        renderDone = true;
        while (ackWaiters.length) ackWaiters.shift()?.();
        setStatus('error');
        setErrorMsg(msg.message);
        threeRenderer?.dispose();
      }
    };

    ws.onerror = () => {
      if (!renderDone) {
        setStatus('error');
        setErrorMsg('WebSocket connection to local FFmpeg server failed.');
      }
      threeRenderer?.dispose();
    };

    ws.onclose = () => {
      if (!renderDone && !cancelFlagRef.current) {
        setStatus((prev) => (prev === 'rendering' ? 'error' : prev));
        setErrorMsg((prev) => prev || 'Connection to local render server closed unexpectedly.');
      }
      threeRenderer?.dispose();
    };

    ws.onopen = async () => {
      try {
        const readyPromise = waitForReady();
        ws.send(
          JSON.stringify({
            type: 'start',
            projectId: project.id,
            width: dims.width,
            height: dims.height,
            fps: project.fps,
            totalFrames,
            audioFilename: exportAudioFilename,
            audioStartSec: clipStart,
            audioDurationSec: duration,
            outputFilename,
          })
        );
        await readyPromise;

        for (let f = 0; f < totalFrames; f++) {
          if (renderDone || ws.readyState !== WebSocket.OPEN) break;
          if (cancelFlagRef.current) {
            ws.send(JSON.stringify({ type: 'cancel' }));
            threeRenderer?.dispose();
            return;
          }

          await waitForSlot();
          if (renderDone || ws.readyState !== WebSocket.OPEN) break;

          const t = clipStart + f / project.fps;
          await seekVideoToTime(bgVideoEl, t);
          const audioFrame = sharedAudioAnalyzer.getDeterministicFrame(t, project.settings.visualizerReactivity);

          if (is3D && threeRenderer) {
            threeRenderer.render(dims.width, dims.height, t, project, audioFrame);
          } else if (ctx2d) {
            render2DFrame(ctx2d, dims.width, dims.height, t, project, audioFrame, imageCache, bgVideoEl);
          }

          const blob = await new Promise<Blob>((res) =>
            offCanvas.toBlob((b) => res(b!), 'image/jpeg', 0.85)
          );
          const buf = await blob.arrayBuffer();
          inFlight += 1;
          ws.send(buf);

          if (f % 4 === 0 || f === totalFrames - 1) {
            setProgress(Math.min(98, Math.round(((f + 1) / totalFrames) * 100)));
            setFrameInfo(`Rendered ${f + 1} / ${totalFrames} frames`);
          }
        }

        setFrameInfo('Finalizing MP4 & muxing audio...');
        ws.send(JSON.stringify({ type: 'finish' }));
      } catch (err) {
        setStatus('error');
        setErrorMsg((err as Error).message);
        threeRenderer?.dispose();
      }
    };
  };

  const handleCancel = () => {
    cancelFlagRef.current = true;
    wsRef.current?.close();
    setStatus('idle');
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-xl border border-zinc-800 bg-[#11131b] shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-zinc-800 flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Film className="w-4 h-4 text-violet-400" />
            <span>Export MP4 Video</span>
          </div>
          <button onClick={onClose} disabled={status === 'rendering'} className="text-zinc-400 hover:text-white disabled:opacity-40">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          <div className="grid grid-cols-3 gap-2">
            <label className="space-y-1">
              <span className="text-zinc-400">Aspect Ratio</span>
              <select
                disabled={status === 'rendering'}
                value={project.aspectRatio}
                onChange={(e) => onUpdateProjectMeta({ aspectRatio: e.target.value as AspectRatio })}
                className="w-full rounded bg-zinc-950 border border-zinc-800 px-2 py-1.5 text-zinc-100"
              >
                <option value="16:9">16:9 Landscape</option>
                <option value="9:16">9:16 Portrait</option>
                <option value="1:1">1:1 Square</option>
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-zinc-400">Resolution</span>
              <select
                disabled={status === 'rendering'}
                value={project.resolution}
                onChange={(e) => onUpdateProjectMeta({ resolution: e.target.value as ResolutionPreset })}
                className="w-full rounded bg-zinc-950 border border-zinc-800 px-2 py-1.5 text-zinc-100"
              >
                <option value="720p">720p HD</option>
                <option value="1080p">1080p Full HD</option>
                <option value="4k">4K Ultra HD</option>
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-zinc-400">Frame Rate</span>
              <select
                disabled={status === 'rendering'}
                value={project.fps}
                onChange={(e) => onUpdateProjectMeta({ fps: Number(e.target.value) as 30 | 60 })}
                className="w-full rounded bg-zinc-950 border border-zinc-800 px-2 py-1.5 text-zinc-100"
              >
                <option value={30}>30 FPS</option>
                <option value={60}>60 FPS</option>
              </select>
            </label>
          </div>

          {/* Reel / Selected Part Trim Range (Visual Blue-Handle Trimmer) */}
          <div className="p-3 rounded-lg bg-zinc-950 border border-zinc-800 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-zinc-300 font-medium">Select Part (Reel / Trim)</span>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  disabled={status === 'rendering'}
                  onClick={() => {
                    const s = Number(Math.max(0, currentTime).toFixed(1));
                    const e = Number(Math.min(fullDuration, s + 30).toFixed(1));
                    setStartSec(s);
                    setEndSec(e);
                  }}
                  className="px-2 py-0.5 rounded bg-blue-600/25 hover:bg-blue-600/40 text-blue-300 text-[10px] font-medium"
                >
                  30s Reel from Playhead
                </button>
                <button
                  type="button"
                  disabled={status === 'rendering'}
                  onClick={() => {
                    setStartSec(0);
                    setEndSec(Number(fullDuration.toFixed(1)));
                  }}
                  className="px-2 py-0.5 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-[10px]"
                >
                  Full Song
                </button>
              </div>
            </div>

            {/* Visual Blue-Bordered Trimmer Strip */}
            <div className="pt-6 pb-1 select-none">
              <div
                ref={trimmerRef}
                className="relative h-11 rounded-md bg-zinc-900 border border-zinc-800 overflow-visible flex items-center px-1"
              >
                {/* Decorative waveform/timeline bars across full song */}
                <div className="w-full h-7 flex items-center gap-[2px] opacity-35 pointer-events-none">
                  {Array.from({ length: 48 }).map((_, idx) => {
                    const hPct = 28 + Math.round(Math.abs(Math.sin(idx * 1.37)) * 68);
                    return <div key={idx} className="flex-1 bg-zinc-400 rounded-full" style={{ height: `${hPct}%` }} />;
                  })}
                </div>

                {/* Selected Blue Window */}
                <div
                  onMouseDown={(e) => startTrimDrag(e, 'move')}
                  style={{
                    left: `${(clipStart / fullDuration) * 100}%`,
                    width: `${Math.max(4, ((clipEnd - clipStart) / fullDuration) * 100)}%`,
                  }}
                  className="absolute top-0 bottom-0 bg-blue-500/20 border-y-[3px] border-blue-500 cursor-grab active:cursor-grabbing flex items-center justify-between"
                >
                  {/* Floating Timecode Tooltip */}
                  <div
                    className="absolute -top-7 px-2 py-0.5 rounded bg-zinc-900 border border-zinc-700 text-[10px] font-mono text-white shadow-lg whitespace-nowrap pointer-events-none"
                    style={{
                      left: draggingHandle === 'right' ? 'auto' : '0',
                      right: draggingHandle === 'right' ? '0' : 'auto',
                    }}
                  >
                    {draggingHandle === 'right' ? fmtMMSS(clipEnd) : `${fmtMMSS(clipStart)} – ${fmtMMSS(clipEnd)}`}
                  </div>

                  {/* Left Blue Handle */}
                  <div
                    onMouseDown={(e) => startTrimDrag(e, 'left')}
                    className="w-3.5 h-full bg-blue-500 hover:bg-blue-400 rounded-l cursor-ew-resize flex items-center justify-center gap-[2px] -ml-[2px]"
                    title="Drag start time"
                  >
                    <span className="w-[1.5px] h-4 bg-white/90 rounded-full" />
                    <span className="w-[1.5px] h-4 bg-white/90 rounded-full" />
                  </div>

                  {/* Right Blue Handle */}
                  <div
                    onMouseDown={(e) => startTrimDrag(e, 'right')}
                    className="w-3.5 h-full bg-blue-500 hover:bg-blue-400 rounded-r cursor-ew-resize flex items-center justify-center gap-[2px] -mr-[2px]"
                    title="Drag end time"
                  >
                    <span className="w-[1.5px] h-4 bg-white/90 rounded-full" />
                    <span className="w-[1.5px] h-4 bg-white/90 rounded-full" />
                  </div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label className="flex items-center justify-between bg-zinc-900 px-2.5 py-1 rounded border border-zinc-800">
                <span className="text-zinc-400">Start (s)</span>
                <input
                  type="number"
                  step="0.5"
                  min={0}
                  max={fullDuration}
                  disabled={status === 'rendering'}
                  value={startSec}
                  onChange={(e) => setStartSec(Math.max(0, Number(e.target.value)))}
                  className="w-16 bg-transparent text-right text-zinc-100 font-mono focus:outline-none"
                />
              </label>
              <label className="flex items-center justify-between bg-zinc-900 px-2.5 py-1 rounded border border-zinc-800">
                <span className="text-zinc-400">End (s)</span>
                <input
                  type="number"
                  step="0.5"
                  min={0.5}
                  max={fullDuration}
                  disabled={status === 'rendering'}
                  value={endSec}
                  onChange={(e) => setEndSec(Math.min(fullDuration, Number(e.target.value)))}
                  className="w-16 bg-transparent text-right text-zinc-100 font-mono focus:outline-none"
                />
              </label>
            </div>
          </div>

          <label className="block space-y-1">
            <span className="text-zinc-400">Output Filename</span>
            <input
              disabled={status === 'rendering'}
              value={outputFilename}
              onChange={(e) => setOutputFilename(e.target.value)}
              className="w-full rounded bg-zinc-950 border border-zinc-800 px-2.5 py-1.5 text-zinc-100 font-mono"
            />
          </label>

          <div className="p-3 rounded-lg bg-zinc-950 border border-zinc-800 space-y-1 text-[11px] text-zinc-400">
            <div className="flex justify-between">
              <span>Target Dimensions:</span>
              <span className="text-zinc-200 font-mono">{dims.width} × {dims.height}</span>
            </div>
            <div className="flex justify-between">
              <span>Total Duration / Frames:</span>
              <span className="text-zinc-200 font-mono">{duration.toFixed(1)}s ({totalFrames} frames)</span>
            </div>
            <div className="flex justify-between">
              <span>Audio Sync:</span>
              <span className="text-emerald-400">{project.audio ? `${project.audio.name}` : 'Silent (no audio uploaded)'}</span>
            </div>
          </div>

          {status === 'rendering' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-zinc-300">
                <span className="flex items-center gap-1.5">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-violet-400" />
                  {frameInfo}
                </span>
                <span className="font-mono font-semibold text-violet-300">{progress}%</span>
              </div>
              <div className="h-2 rounded-full bg-zinc-800 overflow-hidden">
                <div className="h-full bg-violet-500 transition-all duration-150" style={{ width: `${progress}%` }} />
              </div>
            </div>
          )}

          {status === 'error' && (
            <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/40 text-red-300 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {status === 'complete' && (
            <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/40 text-emerald-300 space-y-2">
              <div className="flex items-center gap-2 font-semibold">
                <CheckCircle2 className="w-4 h-4" />
                <span>MP4 Rendered!</span>
              </div>
              <a
                href={outputUrl}
                download={outputFilename}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-medium"
              >
                <Download className="w-3.5 h-3.5" />
                Save MP4 File
              </a>
            </div>
          )}
        </div>

        <div className="px-5 py-3 border-t border-zinc-800 bg-[#0d0f15] flex justify-end gap-2">
          {status === 'rendering' ? (
            <button onClick={handleCancel} className="px-4 py-1.5 rounded bg-red-600/80 hover:bg-red-600 text-xs font-medium text-white">
              Cancel Render
            </button>
          ) : (
            <>
              <button onClick={onClose} className="px-4 py-1.5 rounded bg-zinc-800 hover:bg-zinc-700 text-xs text-zinc-200">
                Close
              </button>
              <button
                onClick={startLocalRender}
                className="px-4 py-1.5 rounded bg-violet-600 hover:bg-violet-500 text-xs font-semibold text-white"
              >
                Render MP4
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
