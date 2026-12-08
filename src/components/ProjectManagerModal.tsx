import React, { useEffect, useState } from 'react';
import { FolderOpen, Plus, Copy, Trash2, X, Music } from 'lucide-react';

interface ProjectSummary {
  id: string;
  name: string;
  updatedAt: number;
  templateId: string;
  audioName: string | null;
  lyricCount: number;
}

interface ProjectManagerModalProps {
  currentProjectId: string;
  onSelectProject: (id: string) => void;
  onCreateProject: (name: string) => void;
  onClose: () => void;
}

export const ProjectManagerModal: React.FC<ProjectManagerModalProps> = ({
  currentProjectId,
  onSelectProject,
  onCreateProject,
  onClose,
}) => {
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [newName, setNewName] = useState('');

  const loadList = async () => {
    const res = await fetch('/api/projects');
    if (res.ok) setProjects(await res.json());
  };

  useEffect(() => {
    loadList();
  }, []);

  const handleDuplicate = async (id: string) => {
    await fetch(`/api/projects/${id}/duplicate`, { method: 'POST' });
    loadList();
  };

  const handleDelete = async (id: string) => {
    if (projects.length <= 1) return;
    await fetch(`/api/projects/${id}`, { method: 'DELETE' });
    loadList();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-xl rounded-xl border border-zinc-800 bg-[#11131b] shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-zinc-800 flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <FolderOpen className="w-4 h-4 text-violet-400" />
            <span>Local Projects</span>
          </div>
          <button onClick={onClose} className="text-zinc-400 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="flex gap-2">
            <input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="New project name..."
              className="flex-1 rounded-md bg-zinc-950 border border-zinc-800 px-3 py-2 text-xs text-zinc-100 focus:outline-none focus:border-violet-500"
            />
            <button
              onClick={() => {
                onCreateProject(newName.trim() || 'New Music Video');
                setNewName('');
              }}
              className="px-4 py-2 rounded-md bg-violet-600 hover:bg-violet-500 text-xs font-semibold text-white flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              Create
            </button>
          </div>

          <div className="space-y-2 max-h-80 overflow-y-auto">
            {projects.map((p) => (
              <div
                key={p.id}
                className={`p-3 rounded-lg border flex items-center justify-between ${
                  p.id === currentProjectId
                    ? 'border-violet-500 bg-violet-500/10'
                    : 'border-zinc-800 bg-zinc-900/50 hover:border-zinc-700'
                }`}
              >
                <button
                  onClick={() => {
                    onSelectProject(p.id);
                    onClose();
                  }}
                  className="flex-1 text-left min-w-0 pr-3"
                >
                  <div className="text-xs font-semibold text-zinc-100 truncate">{p.name}</div>
                  <div className="text-[11px] text-zinc-400 flex items-center gap-2 mt-0.5">
                    <span className="flex items-center gap-1">
                      <Music className="w-3 h-3" /> {p.audioName || 'No audio'}
                    </span>
                    <span>•</span>
                    <span>{p.lyricCount} lines</span>
                  </div>
                </button>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => handleDuplicate(p.id)}
                    className="p-1.5 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-300"
                    title="Duplicate project"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => handleDelete(p.id)}
                    disabled={projects.length <= 1}
                    className="p-1.5 rounded bg-zinc-800 hover:bg-red-600/80 disabled:opacity-30 text-zinc-300"
                    title="Delete project"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
