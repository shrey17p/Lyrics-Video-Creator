import React from 'react';
import { Sliders, Type, Box, Sparkles } from 'lucide-react';
import { CustomizationSettings, ProjectData } from '../types';
import { FONT_OPTIONS, VIDEO_TEMPLATES } from '../templates';

interface RightSidebarProps {
  project: ProjectData;
  onUpdateSettings: (patch: Partial<CustomizationSettings>) => void;
}

export const RightSidebar: React.FC<RightSidebarProps> = ({ project, onUpdateSettings }) => {
  const s = project.settings;
  const activeTemplate = VIDEO_TEMPLATES.find((t) => t.id === project.templateId);
  const is3D = activeTemplate?.engine === '3d';

  return (
    <div className="w-[310px] shrink-0 border-l border-zinc-800 bg-[#0d0f15] flex flex-col h-full">
      <div className="h-9 px-3 border-b border-zinc-800 flex items-center gap-2 bg-[#10121a] text-xs font-semibold text-zinc-200">
        <Sliders className="w-3.5 h-3.5 text-violet-400" />
        <span>Inspector & Customization</span>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-4 text-xs">
        {/* Song Metadata */}
        <section className="p-2.5 rounded-lg border border-zinc-800/80 bg-zinc-900/40 space-y-2">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">Track Metadata</div>
          <input
            value={s.songTitle}
            onChange={(e) => onUpdateSettings({ songTitle: e.target.value })}
            placeholder="Song Title"
            className="w-full rounded bg-zinc-950 border border-zinc-800 px-2 py-1.5 text-zinc-100"
          />
          <input
            value={s.artistName}
            onChange={(e) => onUpdateSettings({ artistName: e.target.value })}
            placeholder="Artist Name"
            className="w-full rounded bg-zinc-950 border border-zinc-800 px-2 py-1.5 text-zinc-100"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              value={s.albumLabel}
              onChange={(e) => onUpdateSettings({ albumLabel: e.target.value })}
              placeholder="VOL 001"
              className="rounded bg-zinc-950 border border-zinc-800 px-2 py-1 text-zinc-200"
            />
            <input
              value={s.releaseDate}
              onChange={(e) => onUpdateSettings({ releaseDate: e.target.value })}
              placeholder="Date"
              className="rounded bg-zinc-950 border border-zinc-800 px-2 py-1 text-zinc-200"
            />
          </div>
        </section>

        {/* Typography */}
        <section className="p-2.5 rounded-lg border border-zinc-800/80 bg-zinc-900/40 space-y-2.5">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
            <Type className="w-3.5 h-3.5 text-violet-400" />
            Typography
          </div>

          <select
            value={s.fontFamily}
            onChange={(e) => onUpdateSettings({ fontFamily: e.target.value })}
            className="w-full rounded bg-zinc-950 border border-zinc-800 px-2 py-1.5 text-zinc-100"
          >
            {FONT_OPTIONS.map((f) => (
              <option key={f.label} value={f.value}>
                {f.label}
              </option>
            ))}
          </select>

          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1">
              <span className="text-[10px] text-zinc-400">Size ({s.fontSize}px)</span>
              <input
                type="range"
                min={24}
                max={140}
                value={s.fontSize}
                onChange={(e) => onUpdateSettings({ fontSize: Number(e.target.value) })}
                className="w-full"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[10px] text-zinc-400">Weight</span>
              <select
                value={s.fontWeight}
                onChange={(e) => onUpdateSettings({ fontWeight: e.target.value })}
                className="w-full rounded bg-zinc-950 border border-zinc-800 px-1.5 py-1 text-zinc-200"
              >
                <option value="400">Regular (400)</option>
                <option value="600">SemiBold (600)</option>
                <option value="700">Bold (700)</option>
                <option value="800">ExtraBold (800)</option>
                <option value="900">Black (900)</option>
              </select>
            </label>
          </div>

          <div className="grid grid-cols-3 gap-1">
            {(['left', 'center', 'right'] as const).map((al) => (
              <button
                key={al}
                onClick={() => onUpdateSettings({ textAlign: al })}
                className={`py-1 rounded capitalize ${
                  s.textAlign === al ? 'bg-violet-600 text-white' : 'bg-zinc-800 text-zinc-400'
                }`}
              >
                {al}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1">
              <span className="text-[10px] text-zinc-400">Pos X ({s.textPositionX}%)</span>
              <input
                type="range"
                min={-80}
                max={80}
                value={s.textPositionX}
                onChange={(e) => onUpdateSettings({ textPositionX: Number(e.target.value) })}
                className="w-full"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[10px] text-zinc-400">Pos Y ({s.textPositionY}%)</span>
              <input
                type="range"
                min={-80}
                max={80}
                value={s.textPositionY}
                onChange={(e) => onUpdateSettings({ textPositionY: Number(e.target.value) })}
                className="w-full"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2 items-center">
            <label className="flex items-center justify-between bg-zinc-950 px-2 py-1 rounded border border-zinc-800">
              <span className="text-[11px] text-zinc-300">Primary</span>
              <input
                type="color"
                value={s.textColor}
                onChange={(e) => onUpdateSettings({ textColor: e.target.value })}
                className="w-6 h-5 bg-transparent cursor-pointer"
              />
            </label>
            <label className="flex items-center justify-between bg-zinc-950 px-2 py-1 rounded border border-zinc-800">
              <span className="text-[11px] text-zinc-300">Accent</span>
              <input
                type="color"
                value={s.secondaryColor}
                onChange={(e) => onUpdateSettings({ secondaryColor: e.target.value })}
                className="w-6 h-5 bg-transparent cursor-pointer"
              />
            </label>
          </div>

          <label className="flex items-center justify-between text-[11px] text-zinc-300">
            <span>Gradient Text Fill</span>
            <input
              type="checkbox"
              checked={s.useGradient}
              onChange={(e) => onUpdateSettings({ useGradient: e.target.checked })}
            />
          </label>

          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1">
              <span className="text-[10px] text-zinc-400">Shadow ({s.textShadowBlur})</span>
              <input
                type="range"
                min={0}
                max={45}
                value={s.textShadowBlur}
                onChange={(e) => onUpdateSettings({ textShadowBlur: Number(e.target.value) })}
                className="w-full"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[10px] text-zinc-400">Glow ({s.glowIntensity})</span>
              <input
                type="range"
                min={0}
                max={45}
                value={s.glowIntensity}
                onChange={(e) => onUpdateSettings({ glowIntensity: Number(e.target.value) })}
                className="w-full"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2 items-center">
            <label className="space-y-1">
              <span className="text-[10px] text-zinc-400">Outline ({s.outlineWidth}px)</span>
              <input
                type="range"
                min={0}
                max={10}
                value={s.outlineWidth}
                onChange={(e) => onUpdateSettings({ outlineWidth: Number(e.target.value) })}
                className="w-full"
              />
            </label>
            <label className="flex items-center justify-between bg-zinc-950 px-2 py-1 rounded border border-zinc-800">
              <span className="text-[11px] text-zinc-300">Glow Color</span>
              <input
                type="color"
                value={s.glowColor}
                onChange={(e) => onUpdateSettings({ glowColor: e.target.value })}
                className="w-6 h-5 bg-transparent cursor-pointer"
              />
            </label>
          </div>
        </section>

        {/* Animation & Transitions */}
        <section className="p-2.5 rounded-lg border border-zinc-800/80 bg-zinc-900/40 space-y-2.5">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
            <Sparkles className="w-3.5 h-3.5 text-amber-400" />
            Motion & Transitions
          </div>
          <label className="block space-y-1">
            <div className="flex justify-between text-[11px] text-zinc-400">
              <span>Animation Speed</span>
              <span>{s.animationSpeed.toFixed(1)}x</span>
            </div>
            <input
              type="range"
              min={0.2}
              max={2.5}
              step={0.1}
              value={s.animationSpeed}
              onChange={(e) => onUpdateSettings({ animationSpeed: Number(e.target.value) })}
              className="w-full"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[11px] text-zinc-400">Transition Effect</span>
            <select
              value={s.transitionEffect}
              onChange={(e) => onUpdateSettings({ transitionEffect: e.target.value as CustomizationSettings['transitionEffect'] })}
              className="w-full rounded bg-zinc-950 border border-zinc-800 px-2 py-1.5 text-zinc-200"
            >
              <option value="fade">Fade Crossfade</option>
              <option value="slide-up">Slide Up</option>
              <option value="zoom">Zoom Scale</option>
              <option value="blur">Blur Dissolve</option>
              <option value="spin">3D Spin</option>
              <option value="none">Instant Cut</option>
            </select>
          </label>
        </section>

        {/* 3D & Spatial Kinetic Controls */}
        <section className={`p-2.5 rounded-lg border space-y-2.5 ${is3D ? 'border-violet-500/40 bg-violet-950/15' : 'border-zinc-800/80 bg-zinc-900/40 opacity-75'}`}>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-violet-300">
              <Box className="w-3.5 h-3.5" />
              3D Spatial & Depth
            </div>
            {!is3D && <span className="text-[9px] text-zinc-500">3D templates only</span>}
          </div>

          <label className="block space-y-1">
            <div className="flex justify-between text-[11px] text-zinc-400">
              <span>Extrude Depth</span>
              <span>{s.depth3D.toFixed(2)}</span>
            </div>
            <input
              type="range"
              min={0.1}
              max={2.0}
              step={0.05}
              value={s.depth3D}
              onChange={(e) => onUpdateSettings({ depth3D: Number(e.target.value) })}
              className="w-full"
            />
          </label>

          <div className="grid grid-cols-3 gap-1.5">
            <label className="space-y-1">
              <span className="text-[10px] text-zinc-400">Rot X ({s.rotation3DX}°)</span>
              <input
                type="range"
                min={-45}
                max={45}
                value={s.rotation3DX}
                onChange={(e) => onUpdateSettings({ rotation3DX: Number(e.target.value) })}
                className="w-full"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[10px] text-zinc-400">Rot Y ({s.rotation3DY}°)</span>
              <input
                type="range"
                min={-45}
                max={45}
                value={s.rotation3DY}
                onChange={(e) => onUpdateSettings({ rotation3DY: Number(e.target.value) })}
                className="w-full"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[10px] text-zinc-400">Rot Z ({s.rotation3DZ}°)</span>
              <input
                type="range"
                min={-45}
                max={45}
                value={s.rotation3DZ}
                onChange={(e) => onUpdateSettings({ rotation3DZ: Number(e.target.value) })}
                className="w-full"
              />
            </label>
          </div>

          <label className="block space-y-1">
            <span className="text-[11px] text-zinc-400">Spatial Movement Direction</span>
            <select
              value={s.spatialMovementDir}
              onChange={(e) =>
                onUpdateSettings({ spatialMovementDir: e.target.value as CustomizationSettings['spatialMovementDir'] })
              }
              className="w-full rounded bg-zinc-950 border border-zinc-800 px-2 py-1.5 text-zinc-200"
            >
              <option value="alternating">Alternating 3D Axes (Cinematic)</option>
              <option value="approach">Approach Camera (Z+)</option>
              <option value="recede">Recede Into Universe (Z-)</option>
              <option value="orbit">3D Orbital Sweep</option>
            </select>
          </label>

          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1">
              <span className="text-[10px] text-zinc-400">Cam Angle ({s.spatialCameraAngle}°)</span>
              <input
                type="range"
                min={-45}
                max={45}
                value={s.spatialCameraAngle}
                onChange={(e) => onUpdateSettings({ spatialCameraAngle: Number(e.target.value) })}
                className="w-full"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[10px] text-zinc-400">Words / Chunk ({s.spatialWordsPerChunk})</span>
              <input
                type="range"
                min={1}
                max={5}
                value={s.spatialWordsPerChunk}
                onChange={(e) => onUpdateSettings({ spatialWordsPerChunk: Number(e.target.value) })}
                className="w-full"
              />
            </label>
          </div>
        </section>
      </div>
    </div>
  );
};
