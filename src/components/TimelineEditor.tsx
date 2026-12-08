import React, { useRef, useState } from 'react';
import {
  Music,
  Type,
  Image as ImageIcon,
  Layers,
  Sparkles,
  Wand2,
  ZoomIn,
  ZoomOut,
  Trash2,
  Plus,
} from 'lucide-react';
import { LyricLine, ProjectData, TimelineItem } from '../types';
import { formatTimecode } from '../utils/lyricsParser';

interface TimelineEditorProps {
  project: ProjectData;
  currentTime: number;
  waveformPeaks: number[];
  selectedLyricId: string | null;
  onSelectLyric: (id: string | null) => void;
  onSeek: (t: number) => void;
  onUpdateLyric: (id: string, patch: Partial<LyricLine>) => void;
  onDeleteLyric: (id: string) => void;
  onAddTimelineItem: (track: TimelineItem['track']) => void;
  onUpdateTimelineItem: (id: string, patch: Partial<TimelineItem>) => void;
  onDeleteTimelineItem: (id: string) => void;
}

export const TimelineEditor: React.FC<TimelineEditorProps> = ({
  project,
  currentTime,
  waveformPeaks,
  selectedLyricId,
  onSelectLyric,
  onSeek,
  onUpdateLyric,
  onDeleteLyric,
  onAddTimelineItem,
  onUpdateTimelineItem,
  onDeleteTimelineItem,
}) => {
  const [pxPerSec, setPxPerSec] = useState(42);
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const rulerRef = useRef<HTMLDivElement | null>(null);

  const duration = Math.max(project.audioDuration || 30, 30);
  const totalWidth = Math.ceil(duration * pxPerSec);

  const handleRulerClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!rulerRef.current) return;
    const rect = rulerRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const t = Math.max(0, Math.min(duration, x / pxPerSec));
    onSeek(t);
  };

  const startDragLyric = (
    e: React.MouseEvent,
    line: LyricLine,
    mode: 'move' | 'resize-left' | 'resize-right'
  ) => {
    e.stopPropagation();
    onSelectLyric(line.id);
    const startX = e.clientX;
    const origStart = line.startTime;
    const origEnd = line.endTime;

    const onMove = (ev: MouseEvent) => {
      const dt = (ev.clientX - startX) / pxPerSec;
      if (mode === 'move') {
        const len = origEnd - origStart;
        const ns = Math.max(0, origStart + dt);
        onUpdateLyric(line.id, { startTime: Number(ns.toFixed(2)), endTime: Number((ns + len).toFixed(2)) });
      } else if (mode === 'resize-left') {
        const ns = Math.max(0, Math.min(origEnd - 0.2, origStart + dt));
        onUpdateLyric(line.id, { startTime: Number(ns.toFixed(2)) });
      } else {
        const ne = Math.max(origStart + 0.2, origEnd + dt);
        onUpdateLyric(line.id, { endTime: Number(ne.toFixed(2)) });
      }
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const startDragItem = (
    e: React.MouseEvent,
    item: TimelineItem,
    mode: 'move' | 'resize-right'
  ) => {
    e.stopPropagation();
    setSelectedItemId(item.id);
    const startX = e.clientX;
    const origStart = item.startTime;
    const origEnd = item.endTime;

    const onMove = (ev: MouseEvent) => {
      const dt = (ev.clientX - startX) / pxPerSec;
      if (mode === 'move') {
        const len = origEnd - origStart;
        const ns = Math.max(0, origStart + dt);
        onUpdateTimelineItem(item.id, { startTime: Number(ns.toFixed(2)), endTime: Number((ns + len).toFixed(2)) });
      } else {
        const ne = Math.max(origStart + 0.3, origEnd + dt);
        onUpdateTimelineItem(item.id, { endTime: Number(ne.toFixed(2)) });
      }
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const tracks: {
    id: TimelineItem['track'];
    label: string;
    icon: React.ReactNode;
    color: string;
  }[] = [
    { id: 'images', label: 'Images', icon: <ImageIcon className="w-3.5 h-3.5 text-emerald-400" />, color: 'bg-emerald-600/30 border-emerald-500/60 text-emerald-200' },
    { id: 'backgrounds', label: 'Backgrounds', icon: <Layers className="w-3.5 h-3.5 text-sky-400" />, color: 'bg-sky-600/30 border-sky-500/60 text-sky-200' },
    { id: 'animations', label: 'Animations', icon: <Sparkles className="w-3.5 h-3.5 text-amber-400" />, color: 'bg-amber-600/30 border-amber-500/60 text-amber-200' },
    { id: 'effects', label: 'Effects', icon: <Wand2 className="w-3.5 h-3.5 text-pink-400" />, color: 'bg-pink-600/30 border-pink-500/60 text-pink-200' },
  ];

  // Ruler tick marks every 1s or 5s depending on zoom
  const tickStep = pxPerSec >= 35 ? 1 : 5;
  const ticks: number[] = [];
  for (let s = 0; s <= duration; s += tickStep) ticks.push(s);

  return (
    <div className="h-[250px] border-t border-zinc-800 bg-[#0b0d13] flex flex-col select-none shrink-0">
      {/* Timeline Toolbar */}
      <div className="h-8 px-3 border-b border-zinc-800/80 flex items-center justify-between bg-[#10121a] text-xs">
        <div className="flex items-center gap-3">
          <span className="font-semibold text-zinc-300 tracking-wide uppercase text-[11px]">Timeline</span>
          <span className="text-zinc-500 text-[11px]">Drag clips to move • Drag edges to resize</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setPxPerSec((p) => Math.max(12, p - 10))}
            className="p-1 rounded hover:bg-zinc-800 text-zinc-400"
            title="Zoom Out"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <input
            type="range"
            min={12}
            max={110}
            value={pxPerSec}
            onChange={(e) => setPxPerSec(Number(e.target.value))}
            className="w-24 h-1 bg-zinc-700 rounded cursor-pointer"
          />
          <button
            onClick={() => setPxPerSec((p) => Math.min(110, p + 10))}
            className="p-1 rounded hover:bg-zinc-800 text-zinc-400"
            title="Zoom In"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Main Scrollable Grid */}
      <div className="flex-1 flex overflow-hidden">
        {/* Track Headers */}
        <div className="w-40 shrink-0 border-r border-zinc-800 bg-[#0d0f16] flex flex-col">
          <div className="h-6 border-b border-zinc-800/80 px-2 flex items-center text-[10px] text-zinc-500 font-mono">
            TIMECODE
          </div>
          <div className="h-9 border-b border-zinc-800/60 px-2.5 flex items-center gap-2 text-xs text-zinc-300">
            <Music className="w-3.5 h-3.5 text-cyan-400" />
            <span className="truncate">Audio</span>
          </div>
          <div className="h-9 border-b border-zinc-800/60 px-2.5 flex items-center gap-2 text-xs text-zinc-300">
            <Type className="w-3.5 h-3.5 text-violet-400" />
            <span className="truncate">Lyrics</span>
          </div>
          {tracks.map((tr) => (
            <div
              key={tr.id}
              className="h-8 border-b border-zinc-800/60 px-2.5 flex items-center justify-between text-xs text-zinc-300"
            >
              <div className="flex items-center gap-2 truncate">
                {tr.icon}
                <span className="truncate">{tr.label}</span>
              </div>
              <button
                onClick={() => onAddTimelineItem(tr.id)}
                className="p-0.5 rounded hover:bg-zinc-800 text-zinc-400 hover:text-white"
                title={`Add ${tr.label} clip`}
              >
                <Plus className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>

        {/* Scrollable Tracks Area */}
        <div className="flex-1 overflow-x-auto overflow-y-hidden relative">
          <div style={{ width: totalWidth }} className="relative h-full">
            {/* Playhead vertical line */}
            <div
              className="absolute top-0 bottom-0 w-0.5 bg-violet-400 z-30 pointer-events-none"
              style={{ left: currentTime * pxPerSec }}
            >
              <div className="w-2.5 h-2.5 bg-violet-400 rotate-45 -translate-x-1 -translate-y-0.5" />
            </div>

            {/* Time Ruler */}
            <div
              ref={rulerRef}
              onClick={handleRulerClick}
              className="h-6 border-b border-zinc-800/80 bg-[#10121a] relative cursor-pointer"
            >
              {ticks.map((sec) => (
                <div
                  key={sec}
                  className="absolute top-0 bottom-0 border-l border-zinc-700/60 pl-1 text-[10px] font-mono text-zinc-500 flex items-center"
                  style={{ left: sec * pxPerSec }}
                >
                  {sec % 5 === 0 || pxPerSec >= 55 ? formatTimecode(sec).slice(0, 5) : ''}
                </div>
              ))}
            </div>

            {/* Track 1: Audio Waveform */}
            <div
              onClick={handleRulerClick}
              className="h-9 border-b border-zinc-800/60 relative bg-cyan-950/10 flex items-center cursor-pointer"
            >
              {project.audio ? (
                <div
                  className="h-7 bg-cyan-500/15 border border-cyan-500/40 rounded-sm flex items-center overflow-hidden px-1"
                  style={{ width: Math.max(40, (project.audioDuration || 30) * pxPerSec) }}
                >
                  {waveformPeaks.length > 0 ? (
                    <div className="w-full h-full flex items-center gap-[1px]">
                      {waveformPeaks.map((pk, idx) => (
                        <div
                          key={idx}
                          className="flex-1 bg-cyan-400/75 rounded-full min-w-[1px]"
                          style={{ height: `${Math.max(12, pk * 100)}%` }}
                        />
                      ))}
                    </div>
                  ) : (
                    <span className="text-[11px] text-cyan-300 px-2 truncate">{project.audio.name}</span>
                  )}
                </div>
              ) : (
                <span className="text-[11px] text-zinc-600 px-3">Upload MP3 or WAV audio in Media panel</span>
              )}
            </div>

            {/* Track 2: Lyrics */}
            <div className="h-9 border-b border-zinc-800/60 relative">
              {project.lyrics.map((line) => {
                const left = line.startTime * pxPerSec;
                const width = Math.max(24, (line.endTime - line.startTime) * pxPerSec);
                const isSelected = selectedLyricId === line.id;
                return (
                  <div
                    key={line.id}
                    onMouseDown={(e) => startDragLyric(e, line, 'move')}
                    onDoubleClick={() => onSeek(line.startTime)}
                    className={`absolute top-1 bottom-1 rounded px-2 flex items-center justify-between text-[11px] cursor-grab active:cursor-grabbing border transition ${
                      isSelected
                        ? 'bg-violet-600/45 border-violet-400 text-white z-20 shadow-md shadow-violet-900/40'
                        : 'bg-violet-500/20 border-violet-500/50 text-violet-100 hover:bg-violet-500/30'
                    }`}
                    style={{ left, width }}
                    title={`${line.text} (${formatTimecode(line.startTime)} - ${formatTimecode(line.endTime)})`}
                  >
                    <div
                      onMouseDown={(e) => startDragLyric(e, line, 'resize-left')}
                      className="w-1.5 h-full cursor-ew-resize absolute left-0 top-0"
                    />
                    <span className="truncate pointer-events-none">{line.text}</span>
                    {isSelected && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteLyric(line.id);
                        }}
                        className="ml-1 text-red-300 hover:text-red-100 shrink-0"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                    <div
                      onMouseDown={(e) => startDragLyric(e, line, 'resize-right')}
                      className="w-1.5 h-full cursor-ew-resize absolute right-0 top-0"
                    />
                  </div>
                );
              })}
            </div>

            {/* Tracks 3–6: Images, Backgrounds, Animations, Effects */}
            {tracks.map((tr) => (
              <div key={tr.id} className="h-8 border-b border-zinc-800/60 relative">
                {project.timelineItems
                  .filter((it) => it.track === tr.id)
                  .map((item) => {
                    const left = item.startTime * pxPerSec;
                    const width = Math.max(28, (item.endTime - item.startTime) * pxPerSec);
                    const isSel = selectedItemId === item.id;
                    return (
                      <div
                        key={item.id}
                        onMouseDown={(e) => startDragItem(e, item, 'move')}
                        className={`absolute top-1 bottom-1 rounded px-2 flex items-center justify-between text-[11px] border cursor-grab ${tr.color} ${
                          isSel ? 'ring-1 ring-white' : ''
                        }`}
                        style={{ left, width }}
                      >
                        <span className="truncate pointer-events-none">{item.label}</span>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteTimelineItem(item.id);
                          }}
                          className="ml-1 opacity-70 hover:opacity-100"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                        <div
                          onMouseDown={(e) => startDragItem(e, item, 'resize-right')}
                          className="w-1.5 h-full cursor-ew-resize absolute right-0 top-0"
                        />
                      </div>
                    );
                  })}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
