import { MediaAsset, ProjectData } from '../types';

export interface ProjectSummary {
  id: string;
  name: string;
  updatedAt: number;
  createdAt?: number;
  templateId: string;
  audioName: string | null;
  lyricCount: number;
}

const DB_NAME = 'soniclyric_local_db';
const DB_VERSION = 1;
const STORE_PROJECTS = 'projects';
const STORE_BLOBS = 'media_blobs';

let cachedHasServer: boolean | null = null;

export async function isLocalServerAvailable(): Promise<boolean> {
  if (cachedHasServer !== null) return cachedHasServer;
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 900);
    const res = await fetch('/api/health', { signal: controller.signal });
    window.clearTimeout(timer);
    const ct = res.headers.get('content-type') || '';
    if (!res.ok || !ct.includes('application/json')) {
      cachedHasServer = false;
      return false;
    }
    const data = await res.json();
    cachedHasServer = Boolean(data?.ok && data?.mode === 'local-only');
  } catch {
    cachedHasServer = false;
  }
  return cachedHasServer;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
        db.createObjectStore(STORE_PROJECTS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_BLOBS)) {
        db.createObjectStore(STORE_BLOBS, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbGetAll<T>(storeName: string): Promise<T[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).getAll();
    req.onsuccess = () => resolve(req.result as T[]);
    req.onerror = () => reject(req.error);
  });
}

async function idbGet<T>(storeName: string, key: string): Promise<T | undefined> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).get(key);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error);
  });
}

async function idbPut<T>(storeName: string, value: T): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(value);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function idbDelete(storeName: string, key: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

interface StoredBlobRecord {
  id: string;
  blob: Blob;
  name: string;
  mimetype: string;
}

// Hydrate idb:// media URLs into live browser ObjectURLs
async function hydrateProjectMedia(project: ProjectData): Promise<ProjectData> {
  const resolveUrl = async (asset: MediaAsset): Promise<MediaAsset> => {
    if (!asset.url.startsWith('idb://')) return asset;
    const blobId = asset.url.slice('idb://'.length);
    const rec = await idbGet<StoredBlobRecord>(STORE_BLOBS, blobId);
    if (!rec) return asset;
    return { ...asset, url: URL.createObjectURL(rec.blob) };
  };

  const audio = project.audio ? await resolveUrl(project.audio) : null;
  const images = await Promise.all((project.images || []).map(resolveUrl));
  return { ...project, audio, images };
}

// Convert blob: ObjectURLs back to stable idb:// references before saving to IndexedDB
function dehydrateProjectMedia(project: ProjectData): ProjectData {
  const toIdb = (asset: MediaAsset): MediaAsset => ({
    ...asset,
    url: asset.url.startsWith('blob:') ? `idb://${asset.id}` : asset.url,
  });

  return {
    ...project,
    audio: project.audio ? toIdb(project.audio) : null,
    images: (project.images || []).map(toIdb),
  };
}

export async function getStoredMediaBlob(asset: MediaAsset): Promise<Blob | null> {
  if (asset.url.startsWith('blob:') || asset.url.startsWith('/projects-media/')) {
    const res = await fetch(asset.url);
    return await res.blob();
  }
  const rec = await idbGet<StoredBlobRecord>(STORE_BLOBS, asset.id);
  return rec?.blob || null;
}

export async function listProjects(): Promise<ProjectSummary[]> {
  if (await isLocalServerAvailable()) {
    const res = await fetch('/api/projects');
    if (res.ok) return await res.json();
  }
  const all = await idbGetAll<ProjectData>(STORE_PROJECTS);
  return all
    .map((p) => ({
      id: p.id,
      name: p.name,
      updatedAt: p.updatedAt,
      createdAt: p.createdAt,
      templateId: p.templateId,
      audioName: p.audio?.name || null,
      lyricCount: p.lyrics?.length || 0,
    }))
    .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
}

export async function createProject(
  payload: Omit<ProjectData, 'id' | 'createdAt' | 'updatedAt'>
): Promise<ProjectData> {
  if (await isLocalServerAvailable()) {
    const res = await fetch('/api/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) return await res.json();
  }
  const now = Date.now();
  const id = Math.random().toString(36).slice(2, 10);
  const project: ProjectData = {
    ...payload,
    id,
    createdAt: now,
    updatedAt: now,
  };
  await idbPut(STORE_PROJECTS, dehydrateProjectMedia(project));
  return project;
}

export async function loadProject(id: string): Promise<ProjectData | null> {
  if (await isLocalServerAvailable()) {
    const res = await fetch(`/api/projects/${id}`);
    if (res.ok) return await res.json();
  }
  const found = await idbGet<ProjectData>(STORE_PROJECTS, id);
  if (!found) return null;
  return await hydrateProjectMedia(found);
}

export async function saveProject(project: ProjectData): Promise<void> {
  if (await isLocalServerAvailable()) {
    await fetch(`/api/projects/${project.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(project),
    });
    return;
  }
  const toSave = dehydrateProjectMedia({ ...project, updatedAt: Date.now() });
  await idbPut(STORE_PROJECTS, toSave);
}

export async function duplicateProject(id: string): Promise<ProjectData | null> {
  if (await isLocalServerAvailable()) {
    const res = await fetch(`/api/projects/${id}/duplicate`, { method: 'POST' });
    if (res.ok) return await res.json();
  }
  const src = await idbGet<ProjectData>(STORE_PROJECTS, id);
  if (!src) return null;
  const now = Date.now();
  const newId = Math.random().toString(36).slice(2, 10);
  const copy: ProjectData = {
    ...src,
    id: newId,
    name: `${src.name} (Copy)`,
    createdAt: now,
    updatedAt: now,
  };
  await idbPut(STORE_PROJECTS, copy);
  return await hydrateProjectMedia(copy);
}

export async function deleteProject(id: string): Promise<void> {
  if (await isLocalServerAvailable()) {
    await fetch(`/api/projects/${id}`, { method: 'DELETE' });
    return;
  }
  await idbDelete(STORE_PROJECTS, id);
}

export async function saveMediaFile(projectId: string, file: File): Promise<MediaAsset | null> {
  if (await isLocalServerAvailable()) {
    const form = new FormData();
    form.append('files', file);
    const res = await fetch(`/api/projects/${projectId}/media`, { method: 'POST', body: form });
    if (res.ok) {
      const data = await res.json();
      return data.files?.[0] || null;
    }
  }
  const assetId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  await idbPut<StoredBlobRecord>(STORE_BLOBS, {
    id: assetId,
    blob: file,
    name: file.name,
    mimetype: file.type,
  });
  const objectUrl = URL.createObjectURL(file);
  return {
    id: assetId,
    name: file.name,
    filename: file.name,
    size: file.size,
    mimetype: file.type,
    url: objectUrl,
  };
}

export async function saveImageFromUrl(projectId: string, imageUrl: string): Promise<MediaAsset> {
  if (await isLocalServerAvailable()) {
    try {
      const res = await fetch(`/api/projects/${projectId}/fetch-image-url`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: imageUrl }),
      });
      const text = await res.text();
      if (res.ok && text) {
        const data = JSON.parse(text);
        if (data.asset) return data.asset;
      } else if (text) {
        try {
          const errData = JSON.parse(text);
          if (errData.error) throw new Error(errData.error);
        } catch {
          // fall back to direct URL below
        }
      }
    } catch (err) {
      if ((err as Error).message && !(err as Error).message.includes('JSON')) {
        console.warn('Local image proxy fallback to direct URL:', err);
      }
    }
  }

  return {
    id: `url-${Date.now().toString(36)}`,
    name: 'Banner URL',
    filename: 'banner-url.jpg',
    url: imageUrl,
  };
}

export async function importFromYouTube(
  projectId: string,
  youtubeUrl: string
): Promise<{
  title: string;
  audio: MediaAsset;
  lyrics: { id: string; text: string; startTime: number; endTime: number }[];
}> {
  if (!(await isLocalServerAvailable())) {
    throw new Error(
      'YouTube audio/caption download requires running SonicLyric locally (npm run dev with yt-dlp installed). On Vercel, please upload an MP3/WAV file.'
    );
  }
  const res = await fetch(`/api/projects/${projectId}/import-youtube`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url: youtubeUrl }),
  });
  const text = await res.text();
  if (!text) {
    throw new Error(
      'Local server needs a restart (Ctrl+C then "npm run dev") to enable YouTube import, and yt-dlp must be installed.'
    );
  }
  let data: {
    error?: string;
    title?: string;
    audio?: MediaAsset;
    lyrics?: { id: string; text: string; startTime: number; endTime: number }[];
  };
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(`Unexpected server response (${res.status}). Restart "npm run dev" and try again.`);
  }
  if (!res.ok) throw new Error(data.error || 'YouTube import failed');
  return {
    title: data.title || 'YouTube Audio',
    audio: data.audio!,
    lyrics: data.lyrics || [],
  };
}

export async function importYouTubeBgClip(
  projectId: string,
  youtubeUrl: string,
  loopClip: boolean,
  startSec: number,
  durationSec: number,
  boomerang: boolean
): Promise<MediaAsset> {
  if (!(await isLocalServerAvailable())) {
    throw new Error('YouTube background video clip requires running locally (npm run dev).');
  }
  const res = await fetch(`/api/projects/${projectId}/import-youtube-bg`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url: youtubeUrl, loopClip, startSec, durationSec, boomerang }),
  });
  const text = await res.text();
  if (!text) throw new Error('Restart "npm run dev" to enable YouTube BG video clip import.');
  const data = JSON.parse(text);
  if (!res.ok) throw new Error(data.error || 'YouTube BG clip failed');
  return data.video;
}
