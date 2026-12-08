import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import multer from 'multer';
import { v4 as uuidv4 } from 'uuid';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const PROJECTS_ROOT = path.resolve(__dirname, '..', 'workspace_projects');

function ensureProjectDirs(projectId) {
  const dir = path.join(PROJECTS_ROOT, projectId);
  const mediaDir = path.join(dir, 'media');
  const exportsDir = path.join(dir, 'exports');
  fs.mkdirSync(mediaDir, { recursive: true });
  fs.mkdirSync(exportsDir, { recursive: true });
  return { dir, mediaDir, exportsDir };
}

function readProjectJson(projectId) {
  const file = path.join(PROJECTS_ROOT, projectId, 'project.json');
  if (!fs.existsSync(file)) return null;
  return JSON.parse(fs.readFileSync(file, 'utf-8'));
}

function writeProjectJson(projectId, data) {
  const { dir } = ensureProjectDirs(projectId);
  const file = path.join(dir, 'project.json');
  fs.writeFileSync(file, JSON.stringify(data, null, 2), 'utf-8');
}

const storage = multer.diskStorage({
  destination: (req, _file, cb) => {
    const { mediaDir } = ensureProjectDirs(req.params.id);
    cb(null, mediaDir);
  },
  filename: (_req, file, cb) => {
    const safeName = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
    cb(null, `${Date.now()}-${safeName}`);
  },
});

const upload = multer({ storage, limits: { fileSize: 500 * 1024 * 1024 } });

export function setupProjectRoutes(app) {
  // List all local projects
  app.get('/api/projects', (_req, res) => {
    try {
      if (!fs.existsSync(PROJECTS_ROOT)) return res.json([]);
      const entries = fs.readdirSync(PROJECTS_ROOT, { withFileTypes: true });
      const projects = [];
      for (const entry of entries) {
        if (!entry.isDirectory()) continue;
        const data = readProjectJson(entry.name);
        if (data) {
          projects.push({
            id: data.id,
            name: data.name,
            updatedAt: data.updatedAt,
            createdAt: data.createdAt,
            templateId: data.templateId,
            audioName: data.audio?.name || null,
            lyricCount: data.lyrics?.length || 0,
          });
        }
      }
      projects.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      res.json(projects);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // Create a new project
  app.post('/api/projects', (req, res) => {
    try {
      const id = uuidv4().slice(0, 8);
      const now = Date.now();
      const projectData = {
        ...req.body,
        id,
        name: req.body?.name || 'Untitled Music Video',
        createdAt: now,
        updatedAt: now,
      };
      writeProjectJson(id, projectData);
      res.json(projectData);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // Get a project by ID
  app.get('/api/projects/:id', (req, res) => {
    try {
      const data = readProjectJson(req.params.id);
      if (!data) return res.status(404).json({ error: 'Project not found' });
      res.json(data);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // Save/update a project
  app.put('/api/projects/:id', (req, res) => {
    try {
      const id = req.params.id;
      const updated = {
        ...req.body,
        id,
        updatedAt: Date.now(),
      };
      writeProjectJson(id, updated);
      res.json(updated);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // Duplicate a project (including local media)
  app.post('/api/projects/:id/duplicate', (req, res) => {
    try {
      const srcId = req.params.id;
      const srcData = readProjectJson(srcId);
      if (!srcData) return res.status(404).json({ error: 'Source project not found' });

      const newId = uuidv4().slice(0, 8);
      const srcDir = path.join(PROJECTS_ROOT, srcId);
      const { dir: destDir } = ensureProjectDirs(newId);

      // Copy media files
      const srcMedia = path.join(srcDir, 'media');
      const destMedia = path.join(destDir, 'media');
      if (fs.existsSync(srcMedia)) {
        for (const f of fs.readdirSync(srcMedia)) {
          fs.copyFileSync(path.join(srcMedia, f), path.join(destMedia, f));
        }
      }

      // Rewrite media URLs to new project ID
      const replaceProjectUrl = (url) =>
        typeof url === 'string' ? url.replace(`/projects-media/${srcId}/`, `/projects-media/${newId}/`) : url;

      const now = Date.now();
      const newData = {
        ...srcData,
        id: newId,
        name: `${srcData.name} (Copy)`,
        createdAt: now,
        updatedAt: now,
        audio: srcData.audio
          ? { ...srcData.audio, url: replaceProjectUrl(srcData.audio.url) }
          : null,
        images: (srcData.images || []).map((img) => ({
          ...img,
          url: replaceProjectUrl(img.url),
        })),
      };

      writeProjectJson(newId, newData);
      res.json(newData);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // Delete a project
  app.delete('/api/projects/:id', (req, res) => {
    try {
      const dir = path.join(PROJECTS_ROOT, req.params.id);
      if (fs.existsSync(dir)) {
        fs.rmSync(dir, { recursive: true, force: true });
      }
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // Upload media (audio or images)
  app.post('/api/projects/:id/media', upload.array('files', 30), (req, res) => {
    try {
      const id = req.params.id;
      const uploaded = (req.files || []).map((file) => ({
        id: uuidv4().slice(0, 8),
        name: file.originalname,
        filename: file.filename,
        size: file.size,
        mimetype: file.mimetype,
        url: `/projects-media/${id}/media/${file.filename}`,
        localPath: file.path,
      }));
      res.json({ files: uploaded });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // List exported MP4 files for a project
  app.get('/api/projects/:id/exports', (req, res) => {
    try {
      const exportsDir = path.join(PROJECTS_ROOT, req.params.id, 'exports');
      if (!fs.existsSync(exportsDir)) return res.json([]);
      const files = fs
        .readdirSync(exportsDir)
        .filter((f) => f.endsWith('.mp4'))
        .map((f) => {
          const stat = fs.statSync(path.join(exportsDir, f));
          return {
            filename: f,
            size: stat.size,
            createdAt: stat.mtimeMs,
            url: `/projects-media/${req.params.id}/exports/${f}`,
          };
        })
        .sort((a, b) => b.createdAt - a.createdAt);
      res.json(files);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });
}
