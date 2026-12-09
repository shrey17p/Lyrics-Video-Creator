import express from 'express';
import cors from 'cors';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { setupProjectRoutes, PROJECTS_ROOT } from './projects.js';
import { setupRenderWebSocket, setupRenderRoutes } from './render.js';
import { setupTranscribeRoutes } from './transcribe.js';
import { setupYouTubeAndUrlRoutes } from './youtube.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = process.env.PORT || 3001;
const app = express();

app.use(cors());
app.use(express.json({ limit: '50mb' }));

// Ensure workspace_projects directory exists
if (!fs.existsSync(PROJECTS_ROOT)) {
  fs.mkdirSync(PROJECTS_ROOT, { recursive: true });
}

// Serve uploaded media and exports locally
app.use('/projects-media', express.static(PROJECTS_ROOT));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, mode: 'local-only', projectsRoot: PROJECTS_ROOT });
});

setupProjectRoutes(app);
setupRenderRoutes(app);
setupTranscribeRoutes(app);
setupYouTubeAndUrlRoutes(app);

const server = http.createServer(app);
setupRenderWebSocket(server);

server.listen(PORT, '127.0.0.1', () => {
  console.log(`[SonicLyric Server] Running locally at http://127.0.0.1:${PORT}`);
  console.log(`[SonicLyric Server] Projects stored in ${PROJECTS_ROOT}`);
});
