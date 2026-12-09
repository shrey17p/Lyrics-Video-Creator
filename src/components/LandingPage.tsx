import React from 'react';
import { ArrowRight, Disc3, FolderOpen, Plus, ThumbsUp, Bell } from 'lucide-react';

interface LandingPageProps {
  onOpenDashboard: () => void;
  onCreateNew: () => void;
}

export const LandingPage: React.FC<LandingPageProps> = ({ onOpenDashboard, onCreateNew }) => {
  return (
    <div className="min-h-screen w-screen overflow-y-auto bg-[#07080c] text-zinc-100 flex flex-col selection:bg-white/20">
      {/* Minimal Studio Header */}
      <header className="h-16 px-6 md:px-12 border-b border-white/[0.07] flex items-center justify-between shrink-0 bg-[#07080c]/90 backdrop-blur-md sticky top-0 z-20">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-md bg-white text-black flex items-center justify-center">
            <Disc3 className="w-4 h-4" />
          </div>
          <span className="font-semibold text-sm tracking-tight text-white">SonicLyric</span>
          <span className="text-[11px] text-zinc-500 font-mono hidden sm:inline">/ STUDIO</span>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={onOpenDashboard}
            className="px-3.5 py-1.5 rounded-md text-xs font-medium text-zinc-300 hover:text-white hover:bg-white/[0.06] transition flex items-center gap-1.5"
          >
            <FolderOpen className="w-3.5 h-3.5" />
            Projects
          </button>
          <button
            onClick={onCreateNew}
            className="px-3.5 py-1.5 rounded-md bg-white hover:bg-zinc-200 text-black text-xs font-semibold flex items-center gap-1.5 transition"
          >
            <Plus className="w-3.5 h-3.5" />
            New Video
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-6 md:px-10 py-14 md:py-20 flex flex-col justify-between gap-16">
        {/* Asymmetric Hero */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-5 space-y-6">
            <div className="text-[11px] font-mono uppercase tracking-[0.18em] text-zinc-400">
              Browser-Based Lyric Video Engine
            </div>

            <h1 className="text-4xl md:text-5xl font-bold tracking-tight text-white leading-[1.08]">
              Lyric videos,
              <br />
              built in minutes.
            </h1>

            <p className="text-sm md:text-[15px] text-zinc-400 leading-relaxed max-w-md">
              Drop in your MP3, cover art, and lyrics. Sync lines with a single click, pair them with rotating vinyl
              graphics and stereo L·C·R meters, and render MP4s locally without uploading files to any server.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                onClick={onCreateNew}
                className="px-5 py-2.5 rounded-lg bg-white hover:bg-zinc-200 text-black text-xs font-semibold inline-flex items-center gap-2 transition"
              >
                Start Creating
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={onOpenDashboard}
                className="px-5 py-2.5 rounded-lg border border-white/[0.12] hover:border-white/25 hover:bg-white/[0.04] text-zinc-200 text-xs font-medium inline-flex items-center gap-2 transition"
              >
                Open Saved Projects
              </button>
            </div>

            <div className="pt-4 border-t border-white/[0.08] flex flex-wrap gap-x-6 gap-y-2 text-[11px] font-mono text-zinc-500">
              <span>1080p / 4K MP4</span>
              <span>16:9 · 9:16 · 1:1</span>
              <span>LRC / SRT / ASS</span>
              <span>Zero Database</span>
            </div>
          </div>

          {/* Right: Realistic Studio Output Preview */}
          <div className="lg:col-span-7">
            <div className="rounded-2xl border border-white/[0.1] bg-[#0d0f15] p-2.5 shadow-2xl shadow-black/80">
              {/* Window Top Bar */}
              <div className="h-7 px-3 flex items-center justify-between border-b border-white/[0.06] mb-2.5">
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-zinc-700" />
                  <span className="w-2.5 h-2.5 rounded-full bg-zinc-700" />
                  <span className="w-2.5 h-2.5 rounded-full bg-zinc-700" />
                </div>
                <span className="text-[10px] font-mono text-zinc-500">PREVIEW · 1920×1080 · 30 FPS</span>
              </div>

              {/* Simulated 16:9 Video Canvas */}
              <div className="aspect-video w-full rounded-xl overflow-hidden relative bg-gradient-to-br from-[#2b1a24] via-[#13121a] to-[#08090d] p-5 md:p-7 flex items-center justify-between gap-6">
                {/* Top-left YouTube Overlay Mock */}
                <div className="absolute top-3.5 left-4 flex items-center gap-2">
                  <div className="flex items-center gap-2 bg-black/55 backdrop-blur-md border border-white/10 rounded-full pl-1.5 pr-3 py-1">
                    <div className="w-5 h-5 rounded-full bg-red-600 text-[10px] font-bold flex items-center justify-center text-white">
                      M
                    </div>
                    <div className="leading-none">
                      <div className="text-[9px] font-semibold text-white">MyTunes</div>
                      <div className="text-[8px] text-zinc-400">@mytunes</div>
                    </div>
                  </div>
                  <div className="hidden sm:flex items-center gap-1.5">
                    <span className="px-2 py-1 rounded-full bg-white/15 border border-white/15 text-[8px] font-semibold text-white inline-flex items-center gap-1">
                      <ThumbsUp className="w-2.5 h-2.5" /> LIKE
                    </span>
                    <span className="px-2.5 py-1 rounded-full bg-red-600 text-[8px] font-bold text-white inline-flex items-center gap-1">
                      <Bell className="w-2.5 h-2.5" /> SUBSCRIBE
                    </span>
                  </div>
                </div>

                {/* Left Column: Sleeve + Peeking Vinyl + Title + L-C-R Stereo Meter */}
                <div className="w-[38%] flex flex-col items-center pt-5">
                  <div className="relative flex items-center justify-center">
                    {/* Peeking Vinyl */}
                    <div className="w-20 h-20 md:w-28 md:h-28 rounded-full bg-gradient-to-tr from-zinc-950 via-zinc-800 to-zinc-950 border border-white/10 translate-x-6 shadow-xl flex items-center justify-center">
                      <div className="w-7 h-7 md:w-9 md:h-9 rounded-full bg-gradient-to-br from-rose-500 to-violet-600 border-2 border-zinc-900" />
                    </div>
                    {/* Album Sleeve */}
                    <div className="w-20 h-20 md:w-28 md:h-28 rounded-lg bg-gradient-to-br from-zinc-800 to-zinc-950 border border-white/15 -translate-x-5 shadow-2xl flex flex-col items-center justify-center p-2">
                      <Disc3 className="w-7 h-7 text-zinc-400 mb-1" />
                      <span className="text-[8px] font-mono text-zinc-500 tracking-widest">COVER</span>
                    </div>
                  </div>

                  <div className="mt-3 text-center">
                    <div className="text-xs md:text-sm font-bold text-white tracking-tight">MIDNIGHT HORIZON</div>
                    <div className="text-[10px] text-zinc-400">3D Spatial Audio</div>
                  </div>

                  {/* L - C - R Stereo Visualizer Mock */}
                  <div className="mt-3 w-full max-w-[160px] space-y-1">
                    <div className="flex justify-between text-[8px] font-mono text-zinc-400">
                      <span>L</span>
                      <span>C</span>
                      <span>R</span>
                    </div>
                    <div className="h-2 rounded-full bg-white/10 relative flex items-center justify-center overflow-hidden">
                      <div className="w-3/5 h-full bg-gradient-to-r from-sky-400 via-white to-pink-500 rounded-full opacity-85" />
                      <div className="w-2.5 h-2.5 rounded-full bg-white shadow-[0_0_8px_#fff] absolute translate-x-4" />
                    </div>
                  </div>
                </div>

                {/* Right Column: Scrolling Lyrics */}
                <div className="w-[56%] flex flex-col justify-center gap-3 pr-2">
                  <div className="text-xs md:text-sm font-semibold text-white/25 blur-[1px] select-none">
                    Static fades into the night
                  </div>
                  <div className="text-base md:text-xl font-extrabold text-white leading-snug tracking-tight">
                    Feel the sound move left to right,
                    <br />
                    echoes glowing in the dark
                  </div>
                  <div className="text-xs md:text-sm font-semibold text-white/35 blur-[1px] select-none">
                    Every beat ignites a spark
                  </div>
                  <div className="text-xs md:text-sm font-semibold text-white/20 blur-[1.5px] select-none">
                    Floating through a 3D space
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Clean 3-Step Editorial Strip */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-8 pt-10 border-t border-white/[0.08]">
          <div className="space-y-1.5">
            <div className="text-[11px] font-mono text-zinc-500">01 / MEDIA</div>
            <h3 className="text-sm font-semibold text-white">Upload Song & Artwork</h3>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Load your MP3 or WAV track, cover art, and banner image (or paste an image URL). Saved locally in
              IndexedDB with zero cloud storage.
            </p>
          </div>
          <div className="space-y-1.5">
            <div className="text-[11px] font-mono text-zinc-500">02 / SYNC & STYLE</div>
            <h3 className="text-sm font-semibold text-white">1-Click Lyric Timing</h3>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Import LRC, SRT, or ASS files—or paste plain lyrics and click the Sync button on the player bar as the
              song plays.
            </p>
          </div>
          <div className="space-y-1.5">
            <div className="text-[11px] font-mono text-zinc-500">03 / RENDER</div>
            <h3 className="text-sm font-semibold text-white">Export MP4 Locally</h3>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Customize rotating vinyl discs, 3D stereo L·C·R meters, and YouTube branding, then export crisp MP4s right
              from your browser.
            </p>
          </div>
        </section>
      </main>

      <footer className="px-6 md:px-12 py-5 border-t border-white/[0.06] flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-zinc-500">
        <span>SonicLyric Studio — Local-First Lyrics Video Creator</span>
        <span>All audio, images, and exports stay on your device.</span>
      </footer>
    </div>
  );
};
