import React, { useEffect, useState } from 'react';
import {
  Disc3,
  Plus,
  Copy,
  Trash2,
  Music,
  FileText,
  ArrowLeft,
  Play,
  HardDrive,
} from 'lucide-react';
import {
  ProjectSummary,
  deleteProject,
  duplicateProject,
  isLocalServerAvailable,
  listProjects,
} from '../utils/storageClient';

interface ProjectsDashboardProps {
  onBackHome: () => void;
  onOpenProject: (id: string) => void;
  onCreateProject: (name: string) => void;
}

export const ProjectsDashboard: React.FC<ProjectsDashboardProps> = ({
  onBackHome,
  onOpenProject,
  onCreateProject,
}) => {
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [newName, setNewName] = useState('');
  const [hasServer, setHasServer] = useState(false);

  const refresh = async () => {
    setLoading(true);
    const [srv, list] = await Promise.all([isLocalServerAvailable(), listProjects()]);
    setHasServer(srv);
    setProjects(list);
    setLoading(false);
  };

  useEffect(() => {
    refresh();
  }, []);

  const handleDuplicate = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    await duplicateProject(id);
    refresh();
  };

  const handleDelete = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    await deleteProject(id);
    refresh();
  };

  return (
    <div className="h-screen w-screen overflow-y-auto bg-[#090b10] text-zinc-100 flex flex-col">
      {/* Header */}
      <header className="h-16 px-6 md:px-10 border-b border-zinc-800 bg-[#0d0f16] flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <button
            onClick={onBackHome}
            className="p-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 hover:text-white transition"
            title="Back to Home"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-violet-500 to-fuchsia-600 flex items-center justify-center">
              <Disc3 className="w-4 h-4 text-white" />
            </div>
            <span className="font-bold text-sm text-white">Saved Projects</span>
          </div>
          <span className="hidden sm:inline-flex items-center gap-1.5 text-[11px] px-2.5 py-0.5 rounded-full bg-zinc-900 border border-zinc-800 text-zinc-400">
            <HardDrive className="w-3 h-3 text-emerald-400" />
            {hasServer ? 'Local Disk Storage' : 'Browser IndexedDB Storage'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="New project name..."
            className="hidden sm:block w-52 rounded-lg bg-zinc-950 border border-zinc-800 px-3 py-1.5 text-xs text-zinc-100 focus:outline-none focus:border-violet-500"
          />
          <button
            onClick={() => {
              onCreateProject(newName.trim() || 'Untitled Lyric Video');
              setNewName('');
            }}
            className="px-4 py-2 rounded-lg bg-violet-600 hover:bg-violet-500 text-xs font-semibold text-white flex items-center gap-1.5 shadow-lg shadow-violet-600/20 transition"
          >
            <Plus className="w-3.5 h-3.5" />
            New Video
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-6 py-8">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h2 className="text-lg font-bold text-white">Your Local Projects</h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              All songs, artwork, and synced lyrics are stored locally on your device.
            </p>
          </div>
          <span className="text-xs text-zinc-500">{projects.length} project(s)</span>
        </div>

        {loading ? (
          <div className="text-xs text-zinc-400 py-12 text-center">Loading local projects...</div>
        ) : projects.length === 0 ? (
          <div className="p-12 rounded-2xl border border-dashed border-zinc-800 bg-[#0d0f16] text-center space-y-3">
            <div className="w-12 h-12 rounded-full bg-violet-500/10 text-violet-400 flex items-center justify-center mx-auto">
              <Music className="w-6 h-6" />
            </div>
            <h3 className="text-sm font-semibold text-white">No saved projects yet</h3>
            <p className="text-xs text-zinc-400 max-w-sm mx-auto">
              Create your first lyric video by uploading an MP3, cover image, and lyrics.
            </p>
            <button
              onClick={() => onCreateProject('My First Lyric Video')}
              className="px-4 py-2 rounded-lg bg-violet-600 hover:bg-violet-500 text-xs font-semibold text-white inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              Create First Project
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {projects.map((p) => (
              <div
                key={p.id}
                onClick={() => onOpenProject(p.id)}
                className="group p-4 rounded-xl border border-zinc-800 bg-[#0e1018] hover:border-violet-500/60 hover:bg-[#121420] cursor-pointer transition flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-semibold text-white group-hover:text-violet-300 transition truncate">
                      {p.name}
                    </h3>
                    <span className="text-[10px] font-mono text-zinc-500 shrink-0">
                      {new Date(p.updatedAt || Date.now()).toLocaleDateString()}
                    </span>
                  </div>
                  <div className="space-y-1 text-xs text-zinc-400">
                    <div className="flex items-center gap-1.5 truncate">
                      <Music className="w-3.5 h-3.5 text-violet-400 shrink-0" />
                      <span className="truncate">{p.audioName || 'No audio uploaded yet'}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      <span>{p.lyricCount} lyric lines</span>
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-zinc-800/80 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-violet-400 group-hover:text-violet-300">
                    <Play className="w-3.5 h-3.5" />
                    Open & Edit
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={(e) => handleDuplicate(e, p.id)}
                      className="p-1.5 rounded bg-zinc-900 hover:bg-zinc-800 text-zinc-400 hover:text-white"
                      title="Duplicate project"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={(e) => handleDelete(e, p.id)}
                      className="p-1.5 rounded bg-zinc-900 hover:bg-red-600/80 text-zinc-400 hover:text-white"
                      title="Delete project"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
};
