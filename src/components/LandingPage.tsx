import React from 'react';
import {
  Disc3,
  FolderOpen,
  Plus,
  Sparkles,
  Music,
  Sliders,
  Download,
  ShieldCheck,
  Youtube,
} from 'lucide-react';

interface LandingPageProps {
  onOpenDashboard: () => void;
  onCreateNew: () => void;
}

export const LandingPage: React.FC<LandingPageProps> = ({ onOpenDashboard, onCreateNew }) => {
  const features = [
    {
      icon: <Disc3 className="w-5 h-5 text-violet-400" />,
      title: 'Rotating Vinyl & Disc Styles',
      desc: 'Choose between peeking vinyl sleeves, full turntables with tonearms, iridescent CDs, or clean album covers.',
    },
    {
      icon: <Music className="w-5 h-5 text-pink-400" />,
      title: '3D Stereo L·C·R & 6 Visualizers',
      desc: 'Built-in Left–Center–Right stereo pan meter for 3D/8D audio, layered gradient waves, mirrored waves, and bars.',
    },
    {
      icon: <Sliders className="w-5 h-5 text-amber-400" />,
      title: '1-Click Lyric Sync',
      desc: 'Upload LRC/SRT/ASS files, or paste plain lyrics and simply click the Sync button while your song plays.',
    },
    {
      icon: <Youtube className="w-5 h-5 text-red-400" />,
      title: 'YouTube Channel Branding',
      desc: 'Add your channel logo, @handle badge, and animated Like & Subscribe pills directly into your exported video.',
    },
    {
      icon: <Download className="w-5 h-5 text-emerald-400" />,
      title: 'Local MP4 Export (No Cloud)',
      desc: 'Render crisp 720p, 1080p, or 4K MP4 videos in 16:9, 9:16, or 1:1 directly on your device.',
    },
    {
      icon: <ShieldCheck className="w-5 h-5 text-sky-400" />,
      title: '100% Private & Zero Database',
      desc: 'Your MP3s, artwork, and projects stay saved locally in your browser—nothing is ever uploaded to external servers.',
    },
  ];

  return (
    <div className="h-screen w-screen overflow-y-auto bg-[#090b10] text-zinc-100 flex flex-col">
      {/* Top Navbar */}
      <nav className="h-16 px-6 md:px-12 border-b border-zinc-800/70 flex items-center justify-between shrink-0 bg-[#0b0d14]/80 backdrop-blur-md sticky top-0 z-20">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-violet-500 to-fuchsia-600 flex items-center justify-center shadow-lg shadow-violet-600/25">
            <Disc3 className="w-4 h-4 text-white" />
          </div>
          <span className="font-bold text-base tracking-tight text-white">SonicLyric Studio</span>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={onOpenDashboard}
            className="px-3.5 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-medium text-zinc-200 flex items-center gap-2 transition"
          >
            <FolderOpen className="w-3.5 h-3.5 text-violet-400" />
            My Projects
          </button>
          <button
            onClick={onCreateNew}
            className="px-4 py-2 rounded-lg bg-violet-600 hover:bg-violet-500 text-xs font-semibold text-white flex items-center gap-1.5 shadow-lg shadow-violet-600/25 transition"
          >
            <Plus className="w-3.5 h-3.5" />
            New Video
          </button>
        </div>
      </nav>

      {/* Hero Section */}
      <main className="flex-1 flex flex-col items-center justify-center px-6 py-16 text-center max-w-5xl mx-auto">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-violet-500/10 border border-violet-500/25 text-violet-300 text-xs font-medium mb-6">
          <Sparkles className="w-3.5 h-3.5" />
          <span>100% Browser & Local • No Account • No Database</span>
        </div>

        <h1 className="text-4xl md:text-6xl font-extrabold tracking-tight text-white leading-tight">
          Turn Any Song Into a{' '}
          <span className="bg-gradient-to-r from-violet-400 via-fuchsia-400 to-pink-400 bg-clip-text text-transparent">
            Streaming Lyric Video
          </span>
        </h1>

        <p className="mt-5 text-base md:text-lg text-zinc-400 max-w-2xl leading-relaxed">
          Upload your MP3, cover art, and lyrics. Customize rotating vinyl discs, 3D stereo visualizers, and YouTube
          branding—then export straight to MP4 locally.
        </p>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
          <button
            onClick={onCreateNew}
            className="px-6 py-3 rounded-xl bg-violet-600 hover:bg-violet-500 text-sm font-semibold text-white flex items-center gap-2 shadow-xl shadow-violet-600/25 transition"
          >
            <Plus className="w-4 h-4" />
            Create New Lyric Video
          </button>
          <button
            onClick={onOpenDashboard}
            className="px-6 py-3 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700/80 text-sm font-semibold text-zinc-200 flex items-center gap-2 transition"
          >
            <FolderOpen className="w-4 h-4 text-violet-400" />
            Open Saved Projects
          </button>
        </div>

        {/* Feature Grid */}
        <div className="mt-16 grid grid-cols-1 md:grid-cols-3 gap-4 text-left w-full">
          {features.map((f) => (
            <div
              key={f.title}
              className="p-5 rounded-2xl border border-zinc-800/80 bg-[#0e1018] hover:border-zinc-700 transition space-y-2"
            >
              <div className="w-9 h-9 rounded-lg bg-zinc-900 border border-zinc-800 flex items-center justify-center">
                {f.icon}
              </div>
              <h3 className="text-sm font-semibold text-white">{f.title}</h3>
              <p className="text-xs text-zinc-400 leading-relaxed">{f.desc}</p>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
};
