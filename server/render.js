import { WebSocketServer } from 'ws';
import { spawn } from 'child_process';
import ffmpegPath from 'ffmpeg-static';
import path from 'path';
import fs from 'fs';
import { PROJECTS_ROOT } from './projects.js';

function getFfmpegBinary() {
  if (ffmpegPath && fs.existsSync(ffmpegPath)) return ffmpegPath;
  return 'ffmpeg';
}

export function setupRenderRoutes(app) {
  app.get('/api/render/status', (_req, res) => {
    const bin = getFfmpegBinary();
    res.json({
      ffmpegAvailable: Boolean(bin),
      ffmpegPath: bin,
    });
  });
}

export function setupRenderWebSocket(server) {
  const wss = new WebSocketServer({ server, path: '/ws/render' });

  wss.on('connection', (ws) => {
    let ffmpegProc = null;
    let ffmpegFinished = false;
    let totalFrames = 0;
    let receivedFrames = 0;
    let outputFilePath = null;
    let outputUrl = null;
    let stderrLog = '';

    const cleanup = () => {
      if (ffmpegProc && !ffmpegProc.killed) {
        try {
          if (ffmpegProc.stdin && !ffmpegProc.stdin.destroyed) {
            ffmpegProc.stdin.end();
          }
          ffmpegProc.kill('SIGTERM');
        } catch {
          // ignore
        }
      }
      ffmpegProc = null;
    };

    ws.on('message', (data, isBinary) => {
      if (!isBinary) {
        try {
          const msg = JSON.parse(data.toString());

          if (msg.type === 'start') {
            const {
              projectId,
              width = 1920,
              height = 1080,
              fps = 30,
              totalFrames: tf = 0,
              audioFilename,
              audioStartSec = 0,
              audioDurationSec = null,
              outputFilename,
              codec = 'libx264',
              crf = 18,
            } = msg;

            totalFrames = tf;
            receivedFrames = 0;
            stderrLog = '';

            const exportsDir = path.join(PROJECTS_ROOT, projectId, 'exports');
            fs.mkdirSync(exportsDir, { recursive: true });

            const safeOut = (outputFilename || `export-${Date.now()}.mp4`).replace(/[^a-zA-Z0-9._-]/g, '_');
            const finalName = safeOut.endsWith('.mp4') ? safeOut : `${safeOut}.mp4`;
            outputFilePath = path.join(exportsDir, finalName);
            outputUrl = `/projects-media/${projectId}/exports/${finalName}`;

            const args = [
              '-y',
              '-f', 'image2pipe',
              '-vcodec', 'mjpeg',
              '-framerate', String(fps),
              '-i', 'pipe:0',
            ];

            if (audioFilename) {
              const audioPath = path.join(PROJECTS_ROOT, projectId, 'media', audioFilename);
              if (fs.existsSync(audioPath)) {
                if (audioStartSec > 0) {
                  args.push('-ss', String(audioStartSec));
                }
                if (audioDurationSec && audioDurationSec > 0) {
                  args.push('-t', String(audioDurationSec));
                }
                args.push('-i', audioPath);
              }
            }

            args.push(
              '-c:v', codec,
              '-preset', 'medium',
              '-crf', String(crf),
              '-pix_fmt', 'yuv420p',
              '-vf', `scale=${width}:${height}:flags=lanczos`
            );

            if (audioFilename) {
              args.push('-c:a', 'aac', '-b:a', '320k', '-shortest');
            }

            args.push('-movflags', '+faststart', outputFilePath);

            const bin = getFfmpegBinary();
            ffmpegFinished = false;
            ffmpegProc = spawn(bin, args, { stdio: ['pipe', 'pipe', 'pipe'] });

            // Prevent EPIPE from crashing the Node server if FFmpeg closes stdin early (e.g. -shortest)
            ffmpegProc.stdin.on('error', () => {
              // handled by ffmpegProc close event
            });

            ffmpegProc.stderr.on('data', (chunk) => {
              stderrLog += chunk.toString();
              if (stderrLog.length > 8000) {
                stderrLog = stderrLog.slice(-4000);
              }
            });

            ffmpegProc.on('error', (err) => {
              ffmpegFinished = true;
              if (ws.readyState === ws.OPEN) {
                ws.send(JSON.stringify({ type: 'error', message: `FFmpeg failed to start: ${err.message}` }));
              }
            });

            ffmpegProc.on('close', (code) => {
              ffmpegFinished = true;
              if (ws.readyState === ws.OPEN) {
                if (code === 0 && fs.existsSync(outputFilePath)) {
                  const stat = fs.statSync(outputFilePath);
                  ws.send(
                    JSON.stringify({
                      type: 'complete',
                      url: outputUrl,
                      filename: path.basename(outputFilePath),
                      size: stat.size,
                    })
                  );
                } else {
                  ws.send(
                    JSON.stringify({
                      type: 'error',
                      message: `FFmpeg exited with code ${code}. ${stderrLog.slice(-400)}`,
                    })
                  );
                }
              }
              ffmpegProc = null;
            });

            ws.send(JSON.stringify({ type: 'ready' }));
          } else if (msg.type === 'finish') {
            if (ffmpegProc && ffmpegProc.stdin && ffmpegProc.stdin.writable && !ffmpegProc.stdin.destroyed) {
              ffmpegProc.stdin.end();
            }
          } else if (msg.type === 'cancel') {
            cleanup();
            if (outputFilePath && fs.existsSync(outputFilePath)) {
              try {
                fs.unlinkSync(outputFilePath);
              } catch {
                // ignore
              }
            }
            ws.send(JSON.stringify({ type: 'cancelled' }));
          }
        } catch (err) {
          ws.send(JSON.stringify({ type: 'error', message: err.message }));
        }
      } else {
        // Binary JPEG frame from client canvas
        if (ffmpegFinished || !ffmpegProc) {
          if (ws.readyState === ws.OPEN) {
            ws.send(JSON.stringify({ type: 'ack' }));
          }
          return;
        }
        if (ffmpegProc.stdin && ffmpegProc.stdin.writable && !ffmpegProc.stdin.destroyed) {
          try {
            const ok = ffmpegProc.stdin.write(data);
            receivedFrames += 1;
            if (receivedFrames % 5 === 0 || receivedFrames === totalFrames) {
              if (ws.readyState === ws.OPEN) {
                ws.send(
                  JSON.stringify({
                    type: 'progress',
                    frame: receivedFrames,
                    totalFrames,
                    percent: totalFrames > 0 ? Math.min(99, Math.round((receivedFrames / totalFrames) * 100)) : 0,
                  })
                );
              }
            }
            if (!ok) {
              ffmpegProc.stdin.once('drain', () => {
                if (ws.readyState === ws.OPEN) {
                  ws.send(JSON.stringify({ type: 'ack' }));
                }
              });
            } else {
              if (ws.readyState === ws.OPEN) {
                ws.send(JSON.stringify({ type: 'ack' }));
              }
            }
          } catch {
            if (ws.readyState === ws.OPEN) {
              ws.send(JSON.stringify({ type: 'ack' }));
            }
          }
        } else if (ws.readyState === ws.OPEN) {
          ws.send(JSON.stringify({ type: 'ack' }));
        }
      }
    });

    ws.on('close', () => {
      cleanup();
    });
  });
}
