import { AudioAnalysisFrame, LyricLine, ProjectData } from '../types';

export type ImageCache = Map<string, HTMLImageElement>;

function clamp01(v: number) {
  return Math.max(0, Math.min(1, v));
}

function easeOutExpo(t: number) {
  const x = clamp01(t);
  return x === 1 ? 1 : 1 - Math.pow(2, -10 * x);
}

function easeOutBack(t: number) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  const x = clamp01(t);
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

function easeInOutQuart(t: number) {
  const x = clamp01(t);
  return x < 0.5 ? 8 * x * x * x * x : 1 - Math.pow(-2 * x + 2, 4) / 2;
}

function drawCoverMedia(
  ctx: CanvasRenderingContext2D,
  media: HTMLImageElement | HTMLVideoElement,
  x: number,
  y: number,
  w: number,
  h: number,
  scale = 1,
  offsetX = 0,
  offsetY = 0
) {
  const iw = media instanceof HTMLVideoElement ? media.videoWidth : media.naturalWidth || media.width;
  const ih = media instanceof HTMLVideoElement ? media.videoHeight : media.naturalHeight || media.height;
  if (!iw || !ih) return;
  const ratio = Math.max(w / iw, h / ih) * scale;
  const nw = iw * ratio;
  const nh = ih * ratio;
  const nx = x + (w - nw) * 0.5 + offsetX;
  const ny = y + (h - nh) * 0.5 + offsetY;
  ctx.drawImage(media, nx, ny, nw, nh);
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  scale = 1,
  offsetX = 0,
  offsetY = 0
) {
  drawCoverMedia(ctx, img, x, y, w, h, scale, offsetX, offsetY);
}

function findActiveLyric(lyrics: LyricLine[], t: number) {
  for (let i = 0; i < lyrics.length; i++) {
    if (t >= lyrics[i].startTime && t <= lyrics[i].endTime) return i;
  }
  return -1;
}

function wrapTextLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function getBannerImage(project: ProjectData, imageCache: ImageCache): HTMLImageElement | undefined {
  if (project.activeBackgroundImageId) {
    const found = project.images.find((i) => i.id === project.activeBackgroundImageId);
    if (found) return imageCache.get(found.url);
  }
  return project.images[0] ? imageCache.get(project.images[0].url) : undefined;
}

function getCoverImage(project: ProjectData, imageCache: ImageCache): HTMLImageElement | undefined {
  if (project.albumCoverImageId) {
    const found = project.images.find((i) => i.id === project.albumCoverImageId);
    if (found) return imageCache.get(found.url);
  }
  return project.images[0] ? imageCache.get(project.images[0].url) : undefined;
}

function drawBackground(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  project: ProjectData,
  audio: AudioAnalysisFrame,
  imageCache: ImageCache,
  bgVideo?: HTMLVideoElement | null
) {
  const s = project.settings;
  const tid = project.templateId;
  const sc = w / 1920;
  const bgImg = getBannerImage(project, imageCache);

  // Base gradient / solid
  if (s.backgroundType === 'solid' && !bgImg) {
    ctx.fillStyle = s.backgroundColor;
    ctx.fillRect(0, 0, w, h);
  } else {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, s.backgroundGradientStart);
    grad.addColorStop(0.55, s.backgroundGradientEnd);
    grad.addColorStop(1, s.backgroundColor);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  }

  // Animated organic color mesh (Apple Scroll & AE kinetic ambiance)
  if (tid === 'apple-scroll' || tid.startsWith('kinetic-') || s.backgroundType === 'video-mesh') {
    const cx1 = w * (0.28 + 0.18 * Math.sin(t * 0.35));
    const cy1 = h * (0.32 + 0.18 * Math.cos(t * 0.28));
    const r1 = Math.max(w, h) * (0.65 + audio.bass * 0.18);
    const rg1 = ctx.createRadialGradient(cx1, cy1, 0, cx1, cy1, r1);
    rg1.addColorStop(0, tid === 'apple-scroll' ? 'rgba(148, 52, 88, 0.7)' : `${s.secondaryColor}33`);
    rg1.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg1;
    ctx.fillRect(0, 0, w, h);

    const cx2 = w * (0.72 + 0.16 * Math.cos(t * 0.3));
    const cy2 = h * (0.72 + 0.16 * Math.sin(t * 0.4));
    const rg2 = ctx.createRadialGradient(cx2, cy2, 0, cx2, cy2, r1 * 0.8);
    rg2.addColorStop(0, tid === 'apple-scroll' ? 'rgba(42, 32, 68, 0.78)' : `${s.visualizerColor}28`);
    rg2.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg2;
    ctx.fillRect(0, 0, w, h);
  }

  const bgMedia: HTMLImageElement | HTMLVideoElement | undefined =
    bgVideo && bgVideo.readyState >= 2 ? bgVideo : bgImg;

  // Draw Banner / Background Video or Image if uploaded
  if (bgMedia) {
    ctx.save();
    const blurAmt =
      tid === 'blurred-background' || tid === 'apple-scroll'
        ? Math.max(22, s.backgroundBlur)
        : tid === 'misty-album'
        ? Math.max(2, s.backgroundBlur * 0.4)
        : s.backgroundBlur;

    const filters: string[] = [];
    if (blurAmt > 0) filters.push(`blur(${blurAmt * sc}px)`);
    if (tid === 'misty-album') filters.push('grayscale(100%) contrast(1.08)');
    if (filters.length > 0) ctx.filter = filters.join(' ');

    let imgScale = 1.05;
    let ox = 0;
    let oy = 0;
    if (tid === 'slow-zoom') {
      imgScale = 1.0 + ((t * 0.025) % 0.25);
      ox = Math.sin(t * 0.22) * 24 * sc;
    } else if (s.audioReactiveBg) {
      imgScale = 1.04 + audio.bass * 0.045;
    }

    drawCoverMedia(ctx, bgMedia, 0, 0, w, h, imgScale, ox, oy);
    ctx.restore();

    const dim = tid.startsWith('kinetic-') ? Math.max(0.55, s.backgroundDim) : s.backgroundDim;
    if (dim > 0) {
      ctx.save();
      ctx.globalAlpha = clamp01(dim);
      ctx.fillStyle = s.backgroundOverlayColor || '#000000';
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
  }

  // Subtle ambient beat pulse
  if (s.audioReactiveBg && audio.bass > 0.12) {
    const rg = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w * 0.6);
    rg.addColorStop(0, `${s.visualizerColor}${Math.round(audio.bass * 36).toString(16).padStart(2, '0')}`);
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, w, h);
  }
}

function drawVisualizer(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  project: ProjectData,
  audio: AudioAnalysisFrame
) {
  const s = project.settings;
  if (!s.visualizerEnabled || s.visualizerStyle === 'none') return;
  const sc = w / 1920;
  const style = s.visualizerStyle;
  const color = s.visualizerColor;

  ctx.save();
  if (style === 'bars') {
    const count = Math.min(96, Math.max(20, s.visualizerBarCount));
    const totalW = w * 0.72;
    const startX = (w - totalW) / 2;
    const barW = (totalW / count) * 0.66;
    const gap = totalW / count;
    const baseY = h * 0.9;
    const maxH = h * 0.2;

    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 16 * sc;
    for (let i = 0; i < count; i++) {
      const binIdx = Math.floor((i / count) * 88);
      const val = (audio.bins[binIdx] || 0) / 255;
      const barH = Math.max(4 * sc, val * maxH);
      const x = startX + i * gap;
      ctx.globalAlpha = 0.3 + val * 0.7;
      ctx.beginPath();
      ctx.roundRect(x, baseY - barH, barW, barH, 3 * sc);
      ctx.fill();
    }
  } else if (style === 'waveform') {
    const baseY = h * 0.87;
    const amp = h * 0.09 * s.visualizerReactivity;
    ctx.strokeStyle = color;
    ctx.lineWidth = 3.5 * sc;
    ctx.shadowColor = color;
    ctx.shadowBlur = 16 * sc;
    ctx.beginPath();
    const len = audio.waveform.length;
    for (let i = 0; i < len; i++) {
      const x = (i / (len - 1)) * w;
      const y = baseY + audio.waveform[i] * amp;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  } else if (style === 'circular') {
    const cx = w / 2;
    const cy = h / 2;
    const radius = Math.min(w, h) * 0.25 * (1 + audio.bass * 0.07);
    const count = 80;
    ctx.strokeStyle = color;
    ctx.lineWidth = 4 * sc;
    ctx.shadowColor = color;
    ctx.shadowBlur = 16 * sc;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 - Math.PI / 2;
      const binVal = (audio.bins[Math.floor((i / count) * 80)] || 0) / 255;
      const len = 10 * sc + binVal * 115 * sc;
      ctx.globalAlpha = 0.38 + binVal * 0.62;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius);
      ctx.lineTo(cx + Math.cos(angle) * (radius + len), cy + Math.sin(angle) * (radius + len));
      ctx.stroke();
    }
  } else if (style === 'particles') {
    ctx.fillStyle = color;
    for (let i = 0; i < 60; i++) {
      const seed = i * 137.5;
      const px = ((Math.sin(seed + t * 0.22) * 0.5 + 0.5) * w + t * 22 * (i % 3 === 0 ? 1 : -1)) % w;
      const py = ((Math.cos(seed * 0.7 - t * 0.3) * 0.5 + 0.5) * h) % h;
      const r = (2 + (i % 4) + audio.bass * 5.5) * sc;
      ctx.globalAlpha = 0.22 + audio.mid * 0.55;
      ctx.beginPath();
      ctx.arc(px < 0 ? px + w : px, py < 0 ? py + h : py, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

}

// â”€â”€ AFTER EFFECTS KINETIC LYRICS RENDERERS â”€â”€

function renderKinetic90(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  project: ProjectData,
  audio: AudioAnalysisFrame,
  activeLine: LyricLine | null
) {
  const s = project.settings;
  const sc = w / 1920;
  if (!activeLine) return;

  const words = activeLine.text.split(/\s+/).filter(Boolean);
  const dur = Math.max(0.4, activeLine.endTime - activeLine.startTime);
  const localP = clamp01((t - activeLine.startTime) / dur);
  const wordSpan = 1 / Math.max(1, words.length);
  const currentWordIdx = Math.min(words.length - 1, Math.floor(localP / wordSpan));
  const withinWord = clamp01((localP - currentWordIdx * wordSpan) / wordSpan);

  ctx.save();
  ctx.translate(w / 2, h / 2);

  // Smooth AE camera zoom & orthogonal 90Â° rotation
  const targetRot = currentWordIdx % 2 === 1 ? -Math.PI / 2 : 0;
  const prevRot = (currentWordIdx - 1) % 2 === 1 ? -Math.PI / 2 : 0;
  const rotEase = easeOutExpo(Math.min(1, withinWord * 2.4));
  const camRot = prevRot + (targetRot - prevRot) * rotEase;
  const camScale = 1 + easeOutBack(Math.min(1, withinWord * 2)) * 0.08 + audio.bass * 0.05;

  ctx.scale(camScale, camScale);
  ctx.rotate(camRot);

  words.forEach((word, idx) => {
    if (idx > currentWordIdx) return;
    const isCurrent = idx === currentWordIdx;
    const dist = currentWordIdx - idx;
    if (dist > 4) return;
    const isVert = idx % 2 === 1;

    ctx.save();
    ctx.globalAlpha = isCurrent ? 1 : Math.max(0.12, 0.62 - dist * 0.16);
    if (isVert) ctx.rotate(Math.PI / 2);

    const stepOffset = (idx - currentWordIdx) * 145 * sc;
    const slideIn = isCurrent ? (1 - easeOutExpo(Math.min(1, withinWord * 2.5))) * 110 * sc : 0;
    ctx.translate(isVert ? stepOffset : -dist * 75 * sc + slideIn, isVert ? -dist * 115 * sc + slideIn : stepOffset * 0.35);

    ctx.fillStyle = isCurrent ? s.textColor : '#9ca3af';
    ctx.shadowColor = isCurrent ? s.glowColor : 'rgba(0,0,0,0.8)';
    ctx.shadowBlur = isCurrent ? 28 * sc : 10 * sc;
    ctx.font = `900 ${(isCurrent ? s.fontSize * 1.55 : s.fontSize * 0.92) * sc}px ${s.fontFamily}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(word.toUpperCase(), 0, 0);
    ctx.restore();
  });

  ctx.restore();

}

function renderKineticSlam(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  project: ProjectData,
  audio: AudioAnalysisFrame,
  activeLine: LyricLine | null
) {
  const s = project.settings;
  const sc = w / 1920;
  if (!activeLine) return;

  const words = activeLine.text.split(/\s+/).filter(Boolean);
  const dur = Math.max(0.35, activeLine.endTime - activeLine.startTime);
  const localP = clamp01((t - activeLine.startTime) / dur);
  const idx = Math.min(words.length - 1, Math.floor(localP * words.length));
  const wordP = clamp01((localP * words.length) % 1);

  const slam = easeOutBack(Math.min(1, wordP * 2.8));
  const scale = 2.6 - 1.6 * slam + audio.bass * 0.08;
  const shakeX = wordP < 0.18 ? Math.sin(t * 140) * 14 * sc * (1 - wordP / 0.18) : 0;
  const shakeY = wordP < 0.18 ? Math.cos(t * 120) * 10 * sc * (1 - wordP / 0.18) : 0;

  ctx.save();
  ctx.translate(w / 2 + shakeX, h / 2 + shakeY);
  ctx.scale(scale, scale);

  // Motion-blur ghost echo
  if (wordP < 0.25) {
    ctx.save();
    ctx.globalAlpha = 0.28 * (1 - wordP / 0.25);
    ctx.scale(1.18, 1.18);
    ctx.fillStyle = s.secondaryColor;
    ctx.font = `900 ${s.fontSize * 1.75 * sc}px ${s.fontFamily}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(words[idx].toUpperCase(), 0, 0);
    ctx.restore();
  }

  ctx.fillStyle = s.textColor;
  ctx.shadowColor = s.glowColor;
  ctx.shadowBlur = 32 * sc;
  ctx.font = `900 ${s.fontSize * 1.75 * sc}px ${s.fontFamily}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(words[idx].toUpperCase(), 0, 0);

  // Context subtitle below
  ctx.shadowBlur = 0;
  ctx.globalAlpha = 0.45;
  ctx.font = `600 ${28 * sc}px ${s.fontFamily}`;
  ctx.fillText(activeLine.text, 0, 115 * sc);
  ctx.restore();

}

function renderKineticElastic(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  project: ProjectData,
  audio: AudioAnalysisFrame,
  activeLine: LyricLine | null
) {
  const s = project.settings;
  const sc = w / 1920;
  if (!activeLine) return;

  const words = activeLine.text.split(/\s+/).filter(Boolean);
  const elapsed = t - activeLine.startTime;
  const dur = Math.max(0.4, activeLine.endTime - activeLine.startTime);
  const exitAlpha = clamp01((activeLine.endTime - t) / 0.25);

  ctx.save();
  ctx.globalAlpha = exitAlpha;
  ctx.font = `${s.fontWeight} ${s.fontSize * 1.15 * sc}px ${s.fontFamily}`;
  ctx.textBaseline = 'middle';

  const spaceW = ctx.measureText(' ').width;
  const totalW = words.reduce((acc, wd, i) => acc + ctx.measureText(wd).width + (i > 0 ? spaceW : 0), 0);
  let cursorX = w / 2 - totalW / 2;
  const baseY = h / 2;

  // Animated AE accent underline
  const lineProg = easeOutExpo(elapsed / Math.min(0.6, dur * 0.5));
  ctx.fillStyle = s.secondaryColor;
  ctx.fillRect(w / 2 - (totalW * lineProg) / 2, baseY + s.fontSize * 0.85 * sc, totalW * lineProg, 5 * sc);

  words.forEach((wd, i) => {
    const delay = i * 0.08;
    const p = clamp01((elapsed - delay) / 0.38);
    const bounce = easeOutBack(p);
    const ww = ctx.measureText(wd).width;

    ctx.save();
    ctx.beginPath();
    ctx.rect(cursorX - 10 * sc, baseY - s.fontSize * sc, ww + 20 * sc, s.fontSize * 1.8 * sc);
    ctx.clip();

    ctx.globalAlpha = clamp01(p * 2) * exitAlpha;
    ctx.fillStyle = i === words.length - 1 ? s.secondaryColor : s.textColor;
    ctx.shadowColor = s.textShadowColor;
    ctx.shadowBlur = 18 * sc;
    const yOffset = (1 - bounce) * 90 * sc - audio.bass * 8 * sc;
    ctx.fillText(wd, cursorX, baseY + yOffset);
    ctx.restore();

    cursorX += ww + spaceW;
  });

  ctx.restore();

}

function renderKineticSplit(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  project: ProjectData,
  activeLine: LyricLine | null
) {
  const s = project.settings;
  const sc = w / 1920;
  if (!activeLine) return;

  const elapsed = t - activeLine.startTime;
  const exitP = clamp01((activeLine.endTime - t) / 0.28);
  const p = easeOutExpo(Math.min(1, elapsed / 0.45)) * exitP;

  const mid = Math.ceil(activeLine.text.length / 2);
  const words = activeLine.text.split(/\s+/);
  const splitIdx = Math.ceil(words.length / 2);
  const topText = words.slice(0, splitIdx).join(' ');
  const botText = words.slice(splitIdx).join(' ') || (mid > 0 ? '' : '');

  ctx.save();
  // Center geometric divider bar
  ctx.fillStyle = s.secondaryColor;
  const barW = w * 0.48 * p;
  ctx.fillRect(w / 2 - barW / 2, h / 2 - 2 * sc, barW, 4 * sc);

  ctx.font = `${s.fontWeight} ${s.fontSize * 1.15 * sc}px ${s.fontFamily}`;
  ctx.textAlign = 'center';
  ctx.fillStyle = s.textColor;
  ctx.shadowColor = 'rgba(0,0,0,0.75)';
  ctx.shadowBlur = 20 * sc;

  // Top mask
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, w, h / 2 - 4 * sc);
  ctx.clip();
  ctx.textBaseline = 'bottom';
  ctx.fillText(topText, w / 2, h / 2 - 14 * sc + (1 - p) * 95 * sc);
  ctx.restore();

  // Bottom mask
  if (botText) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, h / 2 + 4 * sc, w, h / 2);
    ctx.clip();
    ctx.textBaseline = 'top';
    ctx.fillText(botText, w / 2, h / 2 + 16 * sc - (1 - p) * 95 * sc);
    ctx.restore();
  }

  ctx.restore();

}

function renderKineticTypeWall(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  project: ProjectData,
  activeIdx: number
) {
  const s = project.settings;
  const sc = w / 1920;
  const lyrics = project.lyrics;
  if (lyrics.length === 0) return;

  const focus = activeIdx >= 0 ? activeIdx : 0;
  const lineStep = 140 * sc;

  ctx.save();
  ctx.translate(w / 2, h / 2);

  for (let i = Math.max(0, focus - 3); i <= Math.min(lyrics.length - 1, focus + 2); i++) {
    const ln = lyrics[i];
    const rel = i - focus;
    const isCurrent = i === activeIdx;
    const p = isCurrent ? easeOutExpo((t - ln.startTime) / 0.35) : 1;

    ctx.save();
    ctx.globalAlpha = isCurrent ? 1 : Math.max(0.1, 0.35 - Math.abs(rel) * 0.1);
    const y = rel * lineStep + (isCurrent ? (1 - p) * 35 * sc : 0);
    ctx.scale(isCurrent ? 1.05 : 0.86, isCurrent ? 1.05 : 0.86);
    ctx.fillStyle = isCurrent ? s.textColor : '#a1a1aa';
    ctx.font = `900 ${s.fontSize * sc}px ${s.fontFamily}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(ln.text.toUpperCase(), 0, y);
    ctx.restore();
  }
  ctx.restore();

}

function drawSpinningVinylDisc(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  t: number,
  coverImg: HTMLImageElement | undefined,
  sc: number,
  variant: 'vinyl' | 'cd' | 'neon-vinyl' = 'vinyl',
  glowColor = '#a855f7',
  bass = 0
) {
  ctx.save();
  ctx.translate(cx, cy);

  if (variant === 'neon-vinyl') {
    ctx.save();
    ctx.strokeStyle = glowColor;
    ctx.lineWidth = (4 + bass * 6) * sc;
    ctx.shadowColor = glowColor;
    ctx.shadowBlur = (22 + bass * 26) * sc;
    ctx.beginPath();
    ctx.arc(0, 0, radius + 8 * sc, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  ctx.rotate(t * 0.85);

  // Outer disc body
  if (variant === 'cd') {
    const cdGrad = ctx.createConicGradient(0, 0, 0);
    cdGrad.addColorStop(0, '#e2e8f0');
    cdGrad.addColorStop(0.2, '#a5f3fc');
    cdGrad.addColorStop(0.4, '#f0abfc');
    cdGrad.addColorStop(0.6, '#cbd5e1');
    cdGrad.addColorStop(0.8, '#93c5fd');
    cdGrad.addColorStop(1, '#e2e8f0');
    ctx.fillStyle = cdGrad;
  } else {
    const vGrad = ctx.createRadialGradient(0, 0, radius * 0.15, 0, 0, radius);
    vGrad.addColorStop(0, '#18181b');
    vGrad.addColorStop(0.45, '#09090b');
    vGrad.addColorStop(0.85, '#1c1c21');
    vGrad.addColorStop(1, '#09090b');
    ctx.fillStyle = vGrad;
  }

  ctx.shadowColor = 'rgba(0,0,0,0.65)';
  ctx.shadowBlur = 32 * sc;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;

  // Grooves
  ctx.strokeStyle = variant === 'cd' ? 'rgba(255,255,255,0.28)' : 'rgba(255,255,255,0.09)';
  ctx.lineWidth = 1.4 * sc;
  for (let r = radius * 0.42; r < radius * 0.94; r += 11 * sc) {
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Diagonal specular highlight on vinyl
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, radius * 0.96, -0.45, 0.2);
  ctx.closePath();
  ctx.fill();

  // Center circular label with cover art
  const labelR = radius * 0.36;
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, labelR, 0, Math.PI * 2);
  ctx.clip();
  if (coverImg) {
    drawCoverImage(ctx, coverImg, -labelR, -labelR, labelR * 2, labelR * 2);
  } else {
    ctx.fillStyle = glowColor;
    ctx.fillRect(-labelR, -labelR, labelR * 2, labelR * 2);
  }
  ctx.restore();

  // Center spindle hole
  ctx.fillStyle = '#09090b';
  ctx.beginPath();
  ctx.arc(0, 0, 8 * sc, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 2 * sc;
  ctx.stroke();

  ctx.restore();

}

function drawMiniVisualizerVariant(
  ctx: CanvasRenderingContext2D,
  vx: number,
  vy: number,
  vw: number,
  vh: number,
  t: number,
  project: ProjectData,
  audio: AudioAnalysisFrame,
  sc: number
) {
  const s = project.settings;
  const variant = s.visualizerVariant || 'layered-wave';
  const color = s.visualizerColor || '#ffffff';
  const accent = s.secondaryColor || '#ec4899';

  ctx.save();
  if (variant === 'bars') {
    const count = 36;
    const gap = vw / count;
    const barW = Math.max(2 * sc, gap * 0.56);
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 12 * sc;
    for (let i = 0; i < count; i++) {
      const binVal = (audio.bins[Math.floor((i / count) * 76)] || 0) / 255;
      const idle = 0.14 + 0.08 * Math.sin(t * 3 + i * 0.35);
      const lvl = Math.max(idle, binVal);
      const bh = Math.max(5 * sc, lvl * vh);
      ctx.globalAlpha = 0.45 + lvl * 0.55;
      ctx.beginPath();
      ctx.roundRect(vx + i * gap, vy + (vh - bh) / 2, barW, bh, 3 * sc);
      ctx.fill();
    }
  } else if (variant === 'layered-wave') {
    // Reference Image 4: Smooth layered glowing pink/blue/accent ribbons + floating dots
    const ribbons = [
      { col: accent, phase: 0, amp: 0.95, alpha: 0.72 },
      { col: '#38bdf8', phase: 1.8, amp: 0.75, alpha: 0.62 },
      { col: color, phase: 3.4, amp: 0.55, alpha: 0.55 },
    ];
    const baseY = vy + vh;
    ribbons.forEach((rb, ri) => {
      ctx.save();
      ctx.globalAlpha = rb.alpha;
      const grad = ctx.createLinearGradient(vx, vy, vx + vw, vy);
      grad.addColorStop(0, rb.col);
      grad.addColorStop(1, ri === 0 ? '#a855f7' : rb.col);
      ctx.fillStyle = grad;
      ctx.shadowColor = rb.col;
      ctx.shadowBlur = 16 * sc;

      ctx.beginPath();
      ctx.moveTo(vx, baseY);
      const pts = 40;
      for (let i = 0; i <= pts; i++) {
        const p = i / pts;
        const binVal = (audio.bins[Math.floor(p * 64)] || 0) / 255;
        const wave = Math.sin(p * Math.PI * 3.2 + t * (2.6 + ri * 0.6) + rb.phase) * 0.5 + 0.5;
        const env = Math.sin(p * Math.PI); // taper ends smoothly
        const hVal = (0.15 + binVal * 0.85) * wave * env * vh * rb.amp;
        ctx.lineTo(vx + p * vw, baseY - hVal);
      }
      ctx.lineTo(vx + vw, baseY);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    });

    // Floating frequency dots above wave
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 28; i++) {
      const p = i / 27;
      const binVal = (audio.bins[Math.floor(p * 68)] || 0) / 255;
      const dx = vx + p * vw;
      const dy = baseY - (0.25 + binVal * 0.85) * vh - 8 * sc;
      ctx.globalAlpha = 0.35 + binVal * 0.65;
      ctx.beginPath();
      ctx.arc(dx, dy, 2.4 * sc, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (variant === 'mirrored-wave') {
    // Reference Image 3: Center-mirrored crisp waveform + floating dots
    const midY = vy + vh / 2;
    const pts = 48;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.5 * sc;
    ctx.shadowColor = color;
    ctx.shadowBlur = 12 * sc;

    for (const dir of [-1, 1]) {
      ctx.beginPath();
      for (let i = 0; i <= pts; i++) {
        const p = i / pts;
        const binVal = (audio.bins[Math.floor(p * 72)] || 0) / 255;
        const env = Math.sin(p * Math.PI);
        const idle = 0.1 + 0.06 * Math.sin(t * 4 + i * 0.5);
        const yOff = Math.max(idle, binVal) * env * (vh * 0.48) * dir;
        const x = vx + p * vw;
        if (i === 0) ctx.moveTo(x, midY + yOff);
        else ctx.lineTo(x, midY + yOff);
      }
      ctx.stroke();
    }

    // Floating sparkle dots
    ctx.fillStyle = color;
    for (let i = 0; i < 24; i++) {
      const p = i / 23;
      const binVal = (audio.bins[Math.floor(p * 64)] || 0) / 255;
      if (binVal < 0.18) continue;
      const env = Math.sin(p * Math.PI);
      const yOff = (binVal * 0.55 + 0.1) * env * vh * (i % 2 === 0 ? 1 : -1);
      ctx.globalAlpha = 0.4 + binVal * 0.6;
      ctx.beginPath();
      ctx.arc(vx + p * vw, midY + yOff, 2.2 * sc, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (variant === 'spectrum-line') {
    const baseY = vy + vh * 0.9;
    const pts = 44;
    ctx.strokeStyle = color;
    ctx.lineWidth = 3 * sc;
    ctx.shadowColor = color;
    ctx.shadowBlur = 14 * sc;
    ctx.beginPath();
    for (let i = 0; i <= pts; i++) {
      const p = i / pts;
      const binVal = (audio.bins[Math.floor(p * 72)] || 0) / 255;
      const idle = 0.12 + 0.06 * Math.sin(t * 3 + i * 0.4);
      const y = baseY - Math.max(idle, binVal) * vh * 0.85;
      const x = vx + p * vw;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  } else if (variant === 'dual-dots') {
    const cols = 28;
    const rows = 5;
    const cellW = vw / cols;
    const cellH = vh / rows;
    ctx.fillStyle = color;
    for (let c = 0; c < cols; c++) {
      const binVal = (audio.bins[Math.floor((c / cols) * 76)] || 0) / 255;
      const activeRows = Math.max(1, Math.round(binVal * rows));
      for (let r = 0; r < activeRows; r++) {
        ctx.globalAlpha = 0.35 + (r / rows) * 0.65;
        ctx.beginPath();
        ctx.arc(vx + c * cellW + cellW / 2, vy + vh - (r + 0.5) * cellH, 3 * sc, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (variant === 'circular-ring') {
    const cx = vx + vw / 2;
    const cy = vy + vh / 2;
    const rad = Math.min(vw, vh) * 0.36;
    const count = 48;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.6 * sc;
    ctx.shadowColor = color;
    ctx.shadowBlur = 10 * sc;
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 - Math.PI / 2;
      const binVal = (audio.bins[Math.floor((i / count) * 72)] || 0) / 255;
      const len = 4 * sc + Math.max(0.1, binVal) * rad * 0.85;
      ctx.globalAlpha = 0.4 + binVal * 0.6;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang) * rad, cy + Math.sin(ang) * rad);
      ctx.lineTo(cx + Math.cos(ang) * (rad + len), cy + Math.sin(ang) * (rad + len));
      ctx.stroke();
    }
  } else if (variant === 'stereo-lcr') {
    // 3D / 8D Stereo Left â€” Center â€” Right Spatial Visualizer
    const midX = vx + vw / 2;
    const midY = vy + vh * 0.52;
    const halfW = vw * 0.42;
    const barH = Math.max(8 * sc, vh * 0.22);

    // Track background
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.beginPath();
    ctx.roundRect(midX - halfW, midY - barH / 2, halfW * 2, barH, barH / 2);
    ctx.fill();

    // Left Channel expanding from center -> left
    const lLvl = clamp01(audio.leftLevel || 0.15);
    const lW = lLvl * halfW;
    ctx.save();
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 14 * sc;
    ctx.beginPath();
    ctx.roundRect(midX - lW, midY - barH / 2, lW, barH, barH / 2);
    ctx.fill();
    ctx.restore();

    // Right Channel expanding from center -> right
    const rLvl = clamp01(audio.rightLevel || 0.15);
    const rW = rLvl * halfW;
    ctx.save();
    ctx.fillStyle = accent;
    ctx.shadowColor = accent;
    ctx.shadowBlur = 14 * sc;
    ctx.beginPath();
    ctx.roundRect(midX, midY - barH / 2, rW, barH, barH / 2);
    ctx.fill();
    ctx.restore();

    // Center tick
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.fillRect(midX - 1.5 * sc, midY - barH * 0.9, 3 * sc, barH * 1.8);

    // Glowing Stereo Pan Orb (moves L <-> C <-> R)
    const pan = Math.max(-1, Math.min(1, audio.stereoPan || 0));
    const orbX = midX + pan * halfW;
    ctx.save();
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = '#ffffff';
    ctx.shadowBlur = 16 * sc;
    ctx.beginPath();
    ctx.arc(orbX, midY, barH * 0.68, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // L / C / R labels
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = `700 ${15 * sc}px Inter, sans-serif`;
    ctx.textBaseline = 'bottom';
    ctx.textAlign = 'left';
    ctx.fillText('L', midX - halfW, midY - barH * 0.85);
    ctx.textAlign = 'center';
    ctx.fillText('C', midX, midY - barH * 1.05);
    ctx.textAlign = 'right';
    ctx.fillText('R', midX + halfW, midY - barH * 0.85);
  }
  ctx.restore();

}

function drawYouTubeOverlay(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  project: ProjectData,
  audio: AudioAnalysisFrame,
  imageCache: ImageCache,
  sc: number
) {
  const s = project.settings;
  if (!s.showChannelBadge && !s.showSubscribeLike) return;

  const pad = 34 * sc;
  const isRight = s.youtubeCorner === 'top-right';
  const isBottom = s.youtubeCorner === 'bottom-left';
  const startY = isBottom ? h - pad - 68 * sc : pad;

  ctx.save();
  let curX = isRight ? w - pad : pad;

  if (s.showChannelBadge) {
    const pillH = 56 * sc;
    const avatarSize = 42 * sc;
    ctx.font = `700 ${19 * sc}px Inter, sans-serif`;
    const nameW = ctx.measureText(s.channelName || 'MyTunes').width;
    ctx.font = `500 ${14 * sc}px Inter, sans-serif`;
    const handleW = ctx.measureText(s.channelHandle || '@mytunes').width;
    const pillW = avatarSize + Math.max(nameW, handleW) + 38 * sc;
    const px = isRight ? curX - pillW : curX;

    // Glass pill
    ctx.fillStyle = 'rgba(15, 17, 24, 0.72)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 1.5 * sc;
    ctx.beginPath();
    ctx.roundRect(px, startY, pillW, pillH, pillH / 2);
    ctx.fill();
    ctx.stroke();

    // Channel Logo Avatar
    const logoAsset = project.channelLogoImageId
      ? project.images.find((i) => i.id === project.channelLogoImageId)
      : undefined;
    const logoImg = logoAsset ? imageCache.get(logoAsset.url) : undefined;
    const ax = px + 8 * sc;
    const ay = startY + (pillH - avatarSize) / 2;
    ctx.save();
    ctx.beginPath();
    ctx.arc(ax + avatarSize / 2, ay + avatarSize / 2, avatarSize / 2, 0, Math.PI * 2);
    ctx.clip();
    if (logoImg) {
      drawCoverImage(ctx, logoImg, ax, ay, avatarSize, avatarSize);
    } else {
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(ax, ay, avatarSize, avatarSize);
      ctx.fillStyle = '#ffffff';
      ctx.font = `800 ${20 * sc}px Inter, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText((s.channelName || 'M')[0].toUpperCase(), ax + avatarSize / 2, ay + avatarSize / 2);
    }
    ctx.restore();

    // Channel Name & Handle
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 ${18 * sc}px Inter, sans-serif`;
    ctx.fillText(s.channelName || 'MyTunes', ax + avatarSize + 12 * sc, startY + 26 * sc);
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.font = `500 ${14 * sc}px Inter, sans-serif`;
    ctx.fillText(s.channelHandle || '@mytunes', ax + avatarSize + 12 * sc, startY + 45 * sc);

    curX = isRight ? px - 14 * sc : px + pillW + 14 * sc;
  }

  if (s.showSubscribeLike) {
    const ctaH = 48 * sc;
    const likeW = 104 * sc;
    const subW = 152 * sc;
    const totalW = likeW + subW + 10 * sc;
    const subCorner = s.subscribeCorner || 'top-right';

    let bx = isRight ? curX - totalW : curX;
    let ctaY = startY + 4 * sc;

    if (subCorner !== 'same') {
      const subRight = subCorner === 'top-right' || subCorner === 'bottom-right';
      const subBottom = subCorner === 'bottom-left' || subCorner === 'bottom-right';
      bx = subRight ? w - pad - totalW : pad;
      ctaY = subBottom ? h - pad - ctaH : pad + 4 * sc;
    }

    const pulse = 1 + (audio.bass > 0.35 ? 0.04 : 0) + Math.sin(t * 3) * 0.015;

    ctx.save();
    ctx.translate(bx + totalW / 2, ctaY + ctaH / 2);
    ctx.scale(pulse, pulse);
    ctx.translate(-(bx + totalW / 2), -(ctaY + ctaH / 2));

    // LIKE Pill
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 1.5 * sc;
    ctx.beginPath();
    ctx.roundRect(bx, ctaY, likeW, ctaH, ctaH / 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = `700 ${16 * sc}px Inter, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const lx = bx + 20 * sc; const ly = ctaY + ctaH / 2; ctx.save(); ctx.strokeStyle = "#fff"; ctx.fillStyle = "#fff"; ctx.lineWidth = 2 * sc; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.fillRect(lx, ly - 2 * sc, 4 * sc, 9 * sc); ctx.beginPath(); ctx.moveTo(lx + 5 * sc, ly - 2 * sc); ctx.lineTo(lx + 8 * sc, ly - 8 * sc); ctx.quadraticCurveTo(lx + 10.5 * sc, ly - 8 * sc, lx + 10 * sc, ly - 4 * sc); ctx.lineTo(lx + 14.5 * sc, ly - 4 * sc); ctx.quadraticCurveTo(lx + 16.5 * sc, ly - 4 * sc, lx + 16 * sc, ly - 1 * sc); ctx.lineTo(lx + 15 * sc, ly + 5 * sc); ctx.quadraticCurveTo(lx + 14.5 * sc, ly + 7 * sc, lx + 12.5 * sc, ly + 7 * sc); ctx.lineTo(lx + 5 * sc, ly + 7 * sc); ctx.closePath(); ctx.stroke(); ctx.restore(); ctx.textAlign = "left"; ctx.fillText("LIKE", bx + 44 * sc, ly + 0.5 * sc);

    // SUBSCRIBE Pill (YouTube Red)
    const sx = bx + likeW + 10 * sc;
    ctx.fillStyle = '#ef4444';
    ctx.shadowColor = 'rgba(239,68,68,0.45)';
    ctx.shadowBlur = 16 * sc;
    ctx.beginPath();
    ctx.roundRect(sx, ctaY, subW, ctaH, ctaH / 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    ctx.fillStyle = '#ffffff';
    ctx.font = `800 ${15 * sc}px Inter, sans-serif`;
    const bellX = sx + 22 * sc; const bellY = ctaY + ctaH / 2; ctx.save(); ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(bellX, bellY - 2 * sc, 5.5 * sc, Math.PI, 0, false); ctx.lineTo(bellX + 7.5 * sc, bellY + 4.5 * sc); ctx.lineTo(bellX - 7.5 * sc, bellY + 4.5 * sc); ctx.closePath(); ctx.fill(); ctx.beginPath(); ctx.arc(bellX, bellY + 6.5 * sc, 2.2 * sc, 0, Math.PI, false); ctx.fill(); ctx.restore(); ctx.textAlign = "left"; ctx.fillText("SUBSCRIBE", sx + 36 * sc, bellY + 0.5 * sc);
    ctx.restore();
  }

  ctx.restore();

}

function renderAppleScroll(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  project: ProjectData,
  audio: AudioAnalysisFrame,
  imageCache: ImageCache
) {
  const s = project.settings;
  const sc = Math.min(w, h) / 1080;
  const isPortrait = h > w;
  const coverImg = getCoverImage(project, imageCache);
  const coverStyle = s.coverStyle || 'sleeve-vinyl-right';

  // â”€â”€ LEFT PANEL (or TOP in Portrait): Cover / Rotating Disc + Title/Artist â”€â”€
  const colCenterX = isPortrait ? w * 0.5 : w * 0.22;
  const coverSize = isPortrait ? w * 0.36 : Math.min(w * 0.25, h * 0.44);
  const coverY = isPortrait ? h * 0.05 : h * 0.16;
  const pulse = 1 + audio.bass * 0.025;

  if (coverStyle === 'turntable-disc') {
    const discR = coverSize * 0.54 * pulse;
    const discCX = colCenterX;
    const discCY = coverY + coverSize * 0.5;
    // Dashed outer orbit ring
    ctx.save();
    ctx.setLineDash([8 * sc, 8 * sc]);
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 2 * sc;
    ctx.beginPath();
    ctx.arc(discCX, discCY, discR + 18 * sc, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    drawSpinningVinylDisc(ctx, discCX, discCY, discR, t, coverImg, sc, 'vinyl', s.visualizerColor, audio.bass);

    // Turntable tonearm on top-right
    ctx.save();
    const pivotX = discCX + discR * 0.92;
    const pivotY = discCY - discR * 0.72;
    ctx.translate(pivotX, pivotY);
    ctx.rotate(0.32 + Math.sin(t * 0.5) * 0.015);
    ctx.strokeStyle = '#d4d4d8';
    ctx.lineWidth = 7 * sc;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-discR * 0.15, discR * 0.85);
    ctx.lineTo(-discR * 0.38, discR * 1.15);
    ctx.stroke();
    ctx.fillStyle = '#3f3f46';
    ctx.beginPath();
    ctx.arc(0, 0, 16 * sc, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else if (coverStyle === 'cd-jewel' || coverStyle === 'floating-vinyl-glow') {
    const discR = coverSize * 0.52 * pulse;
    drawSpinningVinylDisc(
      ctx,
      colCenterX,
      coverY + coverSize * 0.5,
      discR,
      t,
      coverImg,
      sc,
      coverStyle === 'cd-jewel' ? 'cd' : 'neon-vinyl',
      s.visualizerColor,
      audio.bass
    );
  } else {
    // 'cover-only' or 'sleeve-vinyl-right'
    const sleeveX = coverStyle === 'sleeve-vinyl-right' ? colCenterX - coverSize * 0.14 : colCenterX;
    if (coverStyle === 'sleeve-vinyl-right') {
      drawSpinningVinylDisc(
        ctx,
        sleeveX + coverSize * 0.44,
        coverY + coverSize * 0.5,
        coverSize * 0.47,
        t,
        coverImg,
        sc,
        'vinyl',
        s.visualizerColor,
        audio.bass
      );
    }

    ctx.save();
    ctx.translate(sleeveX, coverY + coverSize / 2);
    ctx.scale(pulse, pulse);
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 40 * sc;
    ctx.shadowOffsetY = 12 * sc;
    ctx.beginPath();
    ctx.roundRect(-coverSize / 2, -coverSize / 2, coverSize, coverSize, 18 * sc);
    ctx.fillStyle = '#27272a';
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.clip();
    if (coverImg) {
      drawCoverImage(ctx, coverImg, -coverSize / 2, -coverSize / 2, coverSize, coverSize);
    }
    ctx.restore();
  }

  // Song Title & Artist under cover/disc
  const gapPx = (s.coverTitleGap ?? 44) * sc;
  const metaY = coverY + coverSize + gapPx;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 ${34 * sc}px ${s.fontFamily}`;
  ctx.fillText(s.songTitle, colCenterX, metaY, coverSize * 1.2);
  ctx.fillStyle = 'rgba(255,255,255,0.68)';
  ctx.font = `500 ${23 * sc}px ${s.fontFamily}`;
  ctx.fillText(s.artistName, colCenterX, metaY + 36 * sc, coverSize * 1.2);
  ctx.restore();

  // â”€â”€ MOVABLE & MULTI-VARIANT VISUALIZER â”€â”€
  if (s.visualizerEnabled) {
    const scale = s.visualizerScale || 1.0;
    let vx = colCenterX - (coverSize * 0.95 * scale) / 2;
    let vy = metaY + 58 * sc;
    let vw = coverSize * 0.95 * scale;
    let vh = 64 * sc * scale;

    if (s.visualizerPlacement === 'bottom-full') {
      vw = w * 0.92 * scale;
      vh = 110 * sc * scale;
      vx = (w - vw) / 2;
      vy = h - vh - 12 * sc;
    } else if (s.visualizerPlacement === 'under-lyrics') {
      vw = (isPortrait ? w * 0.8 : w * 0.48) * scale;
      vh = 68 * sc * scale;
      vx = isPortrait ? (w - vw) / 2 : w * 0.43;
      vy = h - vh - 24 * sc;
    }

    // Apply user fine-tune X/Y offset
    vx += ((s.visualizerX || 0) / 100) * (w * 0.45);
    vy += ((s.visualizerY || 0) / 100) * (h * 0.45);

    drawMiniVisualizerVariant(ctx, vx, vy, vw, vh, t, project, audio, sc);
  }

  // â”€â”€ RIGHT PANEL (or BOTTOM in Portrait): Dynamic-Height Smooth Scrolling Lyrics â”€â”€
  const lyrics = project.lyrics;
  if (lyrics.length === 0) return;

  const lyricsX = isPortrait ? w * 0.08 : w * 0.43;
  const lyricsMaxW = isPortrait ? w * 0.84 : w * 0.51;
  const clipTop = isPortrait ? metaY + 135 * sc : h * 0.07;
  const clipBottom = s.visualizerPlacement === 'bottom-full' ? h * 0.84 : h * 0.94;
  const focusY = isPortrait ? clipTop + (clipBottom - clipTop) * 0.28 : h * 0.36;

  let focusIdx = 0;
  let activeIdx = -1;
  for (let i = 0; i < lyrics.length; i++) {
    if (t >= lyrics[i].startTime) {
      focusIdx = i;
      if (t <= lyrics[i].endTime) activeIdx = i;
    } else {
      break;
    }
  }

  const baseFontPx = s.fontSize * sc;
  const lineH = baseFontPx * 1.24;
  const lineGap = 42 * sc;

  const wrappedAll: string[][] = [];
  const yPositions: number[] = [];
  let cursorY = 0;

  ctx.save();
  ctx.font = `${s.fontWeight} ${baseFontPx}px ${s.fontFamily}`;
  for (let i = 0; i < lyrics.length; i++) {
    const lines = wrapTextLines(ctx, lyrics[i].text, lyricsMaxW).slice(0, 4);
    wrappedAll.push(lines);
    yPositions.push(cursorY);
    cursorY += Math.max(1, lines.length) * lineH + lineGap;
  }
  ctx.restore();

  const currentLine = lyrics[focusIdx];
  const transitionDur = 0.55;
  const scrollP = currentLine ? easeInOutQuart(clamp01((t - currentLine.startTime) / transitionDur)) : 1;
  const prevTargetY = focusIdx > 0 ? yPositions[focusIdx - 1] : yPositions[0];
  const currTargetY = yPositions[focusIdx];
  const smoothScrollY = prevTargetY + (currTargetY - prevTargetY) * scrollP;

  ctx.save();
  ctx.beginPath();
  ctx.rect(lyricsX - 24 * sc, clipTop, lyricsMaxW + 48 * sc, clipBottom - clipTop);
  ctx.clip();

  for (let i = Math.max(0, focusIdx - 3); i < Math.min(lyrics.length, focusIdx + 6); i++) {
    const y = focusY + (yPositions[i] - smoothScrollY);
    if (y < clipTop - 260 * sc || y > clipBottom + 120 * sc) continue;

    const isCurrent = i === activeIdx || (activeIdx === -1 && i === focusIdx);
    const dist = Math.abs(i - focusIdx);

    ctx.save();
    if (!isCurrent) {
      ctx.filter = `blur(${Math.min(5, dist * 1.6) * sc}px)`;
      ctx.globalAlpha = i < focusIdx ? 0.24 : Math.max(0.16, 0.48 - dist * 0.09);
    } else {
      ctx.globalAlpha = 1;
      ctx.shadowColor = 'rgba(0,0,0,0.45)';
      ctx.shadowBlur = 18 * sc;
    }

    const scale = isCurrent ? 1.0 : 0.92;
    ctx.translate(lyricsX, y);
    ctx.scale(scale, scale);

    ctx.fillStyle = s.textColor || '#ffffff';
    ctx.font = `${s.fontWeight} ${baseFontPx}px ${s.fontFamily}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    wrappedAll[i].forEach((wl, wi) => ctx.fillText(wl, 0, wi * lineH));
    ctx.restore();
  }

  ctx.restore();
}

function renderVinylEditorial(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  project: ProjectData,
  audio: AudioAnalysisFrame,
  imageCache: ImageCache,
  activeLine: LyricLine | null
) {
  const s = project.settings;
  const sc = w / 1920;

  ctx.fillStyle = '#0c0c0e';
  ctx.fillRect(0, 0, w, h);

  const orbs = [
    { x: w * 0.11, y: h * 0.38, r: 90 * sc },
    { x: w * 0.52, y: h * 0.28, r: 110 * sc },
    { x: w * 0.92, y: h * 0.85, r: 140 * sc },
  ];
  for (const orb of orbs) {
    const rg = ctx.createRadialGradient(orb.x, orb.y, orb.r * 0.2, orb.x, orb.y, orb.r * (1 + audio.bass * 0.15));
    rg.addColorStop(0, 'rgba(255,255,255,0.03)');
    rg.addColorStop(0.6, 'rgba(255,255,255,0.16)');
    rg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(orb.x, orb.y, orb.r * 1.2, 0, Math.PI * 2);
    ctx.fill();
  }

  const drawStar = (sx: number, sy: number, size: number) => {
    ctx.save();
    ctx.translate(sx, sy);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      const ang = (i * Math.PI) / 2;
      ctx.lineTo(Math.cos(ang) * size, Math.sin(ang) * size);
      ctx.lineTo(Math.cos(ang + Math.PI / 4) * size * 0.18, Math.sin(ang + Math.PI / 4) * size * 0.18);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };
  drawStar(w * 0.03, h * 0.06, 26 * sc);
  drawStar(w * 0.02, h * 0.25, 18 * sc);
  drawStar(w * 0.94, h * 0.82, 58 * sc);

  ctx.fillStyle = '#d4d4d8';
  ctx.font = `600 ${26 * sc}px Inter, sans-serif`;
  ctx.textAlign = 'left';
  ctx.fillText('NEW ALBUM LYRICS', w * 0.055, h * 0.18);

  const vx = w * 0.72;
  const vy = h * 0.5;
  const vr = Math.min(w, h) * 0.41 * (1 + audio.bass * 0.025);

  ctx.save();
  ctx.translate(vx, vy);
  ctx.rotate(t * 0.45);
  const vinylGrad = ctx.createRadialGradient(0, 0, vr * 0.2, 0, 0, vr);
  vinylGrad.addColorStop(0, '#18181b');
  vinylGrad.addColorStop(0.5, '#09090b');
  vinylGrad.addColorStop(0.95, '#1f1f23');
  vinylGrad.addColorStop(1, '#3f3f46');
  ctx.fillStyle = vinylGrad;
  ctx.beginPath();
  ctx.arc(0, 0, vr, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 1.5 * sc;
  for (let r = vr * 0.58; r < vr * 0.95; r += 16 * sc) {
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  const artW = vr * 1.15;
  const artH = vr * 0.78;
  ctx.fillStyle = '#09090b';
  ctx.fillRect(-artW / 2 - 12 * sc, -artH / 2 - 12 * sc, artW + 24 * sc, artH + 24 * sc);
  const coverImg = getCoverImage(project, imageCache);
  if (coverImg) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(-artW / 2, -artH / 2, artW, artH);
    ctx.clip();
    ctx.filter = 'grayscale(100%) contrast(1.1)';
    drawCoverImage(ctx, coverImg, -artW / 2, -artH / 2, artW, artH);
    ctx.restore();
  } else {
    ctx.fillStyle = '#27272a';
    ctx.fillRect(-artW / 2, -artH / 2, artW, artH);
  }
  ctx.restore();

  const displayTitle = activeLine ? activeLine.text.toUpperCase() : s.songTitle.toUpperCase();
  ctx.fillStyle = '#f4f4f5';
  ctx.font = `900 ${106 * sc}px ${s.fontFamily}`;
  ctx.textAlign = 'center';
  const titleLines = wrapTextLines(ctx, displayTitle, w * 0.42).slice(0, 3);
  const startY = h * 0.44 - ((titleLines.length - 1) * 110 * sc) / 2;
  titleLines.forEach((ln, idx) => ctx.fillText(ln, w * 0.28, startY + idx * 114 * sc));

  const pillW = 300 * sc;
  const pillH = 54 * sc;
  const pillX = w * 0.28 - pillW / 2;
  const pillY = h * 0.69;
  ctx.fillStyle = '#e4e4e7';
  ctx.beginPath();
  ctx.roundRect(pillX, pillY, pillW, pillH, pillH / 2);
  ctx.fill();

  ctx.fillStyle = '#09090b';
  ctx.font = `700 ${22 * sc}px Inter, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(s.artistName.toUpperCase(), w * 0.28, pillY + pillH / 2);

  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#a1a1aa';
  ctx.font = `500 ${24 * sc}px Inter, sans-serif`;
  ctx.textAlign = 'left';
  ctx.fillText(s.albumLabel, w * 0.055, h * 0.86);
  ctx.textAlign = 'right';
  ctx.fillText(s.releaseDate, w * 0.49, h * 0.86);
}

function renderMistyAlbum(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  project: ProjectData,
  audio: AudioAnalysisFrame,
  imageCache: ImageCache,
  activeLine: LyricLine | null
) {
  const s = project.settings;
  const sc = w / 1920;
  const cardSize = Math.min(w, h) * 0.36;
  const cardX = w * 0.14;
  const cardY = h * 0.31;

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.shadowColor = 'rgba(0,0,0,0.85)';
  ctx.shadowBlur = 16 * sc;
  ctx.font = `700 ${50 * sc}px Georgia, serif`;
  ctx.fillText(s.artistName.toUpperCase(), cardX + cardSize / 2, cardY - 34 * sc);

  ctx.save();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(cardX - 8 * sc, cardY - 8 * sc, cardSize + 16 * sc, cardSize + 16 * sc);
  const coverImg = getCoverImage(project, imageCache);
  if (coverImg) drawCoverImage(ctx, coverImg, cardX, cardY, cardSize, cardSize, 1 + audio.bass * 0.03);
  else {
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(cardX, cardY, cardSize, cardSize);
  }
  ctx.restore();

  ctx.fillStyle = '#e2e8f0';
  ctx.font = `500 ${26 * sc}px Inter, sans-serif`;
  ctx.fillText('NOW YOU ARE LISTENING TO', cardX + cardSize / 2, cardY + cardSize + 52 * sc);
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 ${54 * sc}px Inter, sans-serif`;
  ctx.fillText(s.songTitle.toUpperCase(), cardX + cardSize / 2, cardY + cardSize + 114 * sc);

  if (activeLine) {
    const alpha = clamp01((t - activeLine.startTime) / 0.35);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = '#ffffff';
    ctx.font = `500 ${42 * sc}px Inter, sans-serif`;
    ctx.textAlign = 'center';
    const lines = wrapTextLines(ctx, activeLine.text.toUpperCase(), w * 0.44);
    lines.forEach((ln, idx) => ctx.fillText(ln, w * 0.68, h * 0.5 + idx * 54 * sc));
    ctx.restore();
  }
}

function renderHandwrittenDoodle(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  project: ProjectData,
  activeLine: LyricLine | null
) {
  const s = project.settings;
  const sc = w / 1920;
  if (!activeLine) return;

  const progress = clamp01((t - activeLine.startTime) / 0.45);
  const ease = easeOutBack(progress);

  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.scale(0.92 + 0.08 * ease, 0.92 + 0.08 * ease);
  ctx.globalAlpha = clamp01(progress * 1.4);

  ctx.fillStyle = s.textColor;
  ctx.font = `700 ${Math.max(52, s.fontSize * 1.15) * sc}px ${s.fontFamily}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0,0,0,0.65)';
  ctx.shadowBlur = 18 * sc;

  const lines = wrapTextLines(ctx, activeLine.text, w * 0.68);
  const lineH = 104 * sc;
  const topY = -((lines.length - 1) * lineH) / 2;
  lines.forEach((ln, i) => ctx.fillText(ln, 0, topY + i * lineH));

  const wiggle = Math.sin(t * 4) * 4 * sc;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 6 * sc;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  ctx.beginPath();
  ctx.moveTo(w * 0.16, topY - 70 * sc + wiggle);
  ctx.lineTo(w * 0.17, topY - 105 * sc);
  ctx.lineTo(w * 0.185, topY - 75 * sc);
  ctx.lineTo(w * 0.195, topY - 100 * sc);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(-w * 0.18, -topY + 75 * sc - wiggle);
  ctx.lineTo(-w * 0.17, -topY + 45 * sc);
  ctx.lineTo(-w * 0.155, -topY + 70 * sc);
  ctx.lineTo(-w * 0.145, -topY + 48 * sc);
  ctx.stroke();

  ctx.restore();

}

// â”€â”€ MAIN 2D RENDER ENTRYPOINT â”€â”€

function fmtMMSS(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function drawBottomLeftCoverCard(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  project: ProjectData,
  audio: AudioAnalysisFrame,
  imageCache: ImageCache,
  sc: number
) {
  const s = project.settings;
  if (!s.showCoverCard) return;

  const padX = 86 * sc;
  const bottomY = h - 72 * sc;
  const coverSize = 155 * sc;
  const coverX = padX;
  const coverY = bottomY - coverSize - 84 * sc;
  const coverImg = getCoverImage(project, imageCache);

  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.65)';
  ctx.shadowBlur = 24 * sc;
  ctx.beginPath();
  ctx.roundRect(coverX, coverY, coverSize, coverSize, 10 * sc);
  ctx.fillStyle = '#18181b';
  ctx.fill();
  ctx.clip();
  if (coverImg) {
    drawCoverImage(ctx, coverImg, coverX, coverY, coverSize, coverSize, 1 + audio.bass * 0.03);
  }
  ctx.restore();

  const textGap = Math.max(24, (s.coverTitleGap ?? 44) * 0.75) * sc;
  ctx.save();
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.font = `500 ${19 * sc}px ${s.fontFamily}`;
  ctx.fillText(s.artistName.toUpperCase(), coverX, coverY + coverSize + textGap);

  ctx.fillStyle = '#ffffff';
  ctx.font = `700 ${34 * sc}px ${s.fontFamily}`;
  ctx.fillText(s.songTitle, coverX, coverY + coverSize + textGap + 40 * sc);
  ctx.restore();

  // Bottom-Right Timecode
  ctx.save();
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(255,255,255,0.78)';
  ctx.font = `500 ${21 * sc}px ${s.fontFamily}`;
  ctx.fillText(`${fmtMMSS(t)} - ${fmtMMSS(project.audioDuration || 180)}`, w - padX, h - 134 * sc);
  ctx.restore();
}

function drawMovableOverlayVisualizer(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  project: ProjectData,
  audio: AudioAnalysisFrame,
  sc: number
) {
  const s = project.settings;
  if (!s.visualizerEnabled) return;

  const scale = s.visualizerScale || 1.0;
  const padX = 86 * sc;
  let vw = 460 * sc * scale;
  let vh = 56 * sc * scale;
  let vx = w - padX - vw;
  let vy = h - 72 * sc - vh;

  if (s.visualizerPlacement === 'bottom-full') {
    vw = w * 0.9 * scale;
    vh = 96 * sc * scale;
    vx = (w - vw) / 2;
    vy = h - vh - 16 * sc;
  } else if (s.visualizerPlacement === 'under-lyrics') {
    vw = 520 * sc * scale;
    vh = 64 * sc * scale;
    vx = (w - vw) / 2;
    vy = h * 0.76;
  } else if (s.visualizerPlacement === 'custom') {
    vw = 500 * sc * scale;
    vh = 68 * sc * scale;
    vx = (w - vw) / 2;
    vy = h * 0.5 - vh / 2;
  }

  vx += ((s.visualizerX || 0) / 100) * (w * 0.45);
  vy += ((s.visualizerY || 0) / 100) * (h * 0.45);
  drawMiniVisualizerVariant(ctx, vx, vy, vw, vh, t, project, audio, sc);
}

function renderLofiChillCard(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  project: ProjectData,
  audio: AudioAnalysisFrame,
  imageCache: ImageCache,
  activeLine: LyricLine | null
) {
  const s = project.settings;
  const sc = Math.min(w, h) / 1080;

  drawBottomLeftCoverCard(ctx, w, h, t, project, audio, imageCache, sc);
  drawMovableOverlayVisualizer(ctx, w, h, t, project, audio, sc);

  if (activeLine) {
    const elapsed = t - activeLine.startTime;
    const remaining = activeLine.endTime - t;
    const enterP = easeOutExpo(clamp01(elapsed / 0.42));
    const exitP = clamp01(remaining / 0.28);
    const alpha = Math.min(clamp01(elapsed / 0.25), exitP);

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = s.textColor || '#ffffff';
    ctx.font = `600 ${Math.max(40, s.fontSize * 0.95) * sc}px ${s.fontFamily}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0,0,0,0.75)';
    ctx.shadowBlur = 22 * sc;

    const lines = wrapTextLines(ctx, activeLine.text, w * 0.78).slice(0, 3);
    const lineH = Math.max(40, s.fontSize * 0.95) * 1.28 * sc;
    const startY = h * 0.48 - ((lines.length - 1) * lineH) / 2 + (1 - enterP) * 24 * sc;
    lines.forEach((ln, i) => ctx.fillText(ln, w / 2, startY + i * lineH));
    ctx.restore();
  }
}

function renderColorfulBrushStack(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  project: ProjectData,
  audio: AudioAnalysisFrame,
  imageCache: ImageCache,
  activeLine: LyricLine | null
) {
  const s = project.settings;
  const sc = Math.min(w, h) / 1080;

  ctx.save();
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 28; i++) {
    const px = ((Math.sin(i * 91.3 + t * 0.18) * 0.5 + 0.5) * w) % w;
    const py = ((Math.cos(i * 47.7 - t * 0.22) * 0.5 + 0.5) * h) % h;
    ctx.globalAlpha = 0.25 + 0.35 * Math.sin(t * 2 + i);
    ctx.beginPath();
    ctx.arc(px, py, (1.5 + (i % 3)) * sc, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  drawBottomLeftCoverCard(ctx, w, h, t, project, audio, imageCache, sc);
  drawMovableOverlayVisualizer(ctx, w, h, t, project, audio, sc);

  if (!activeLine) return;

  const words = activeLine.text.split(/\s+/).filter(Boolean);
  const chunkCount = words.length <= 3 ? words.length : words.length <= 7 ? 2 : 3;
  const perChunk = Math.ceil(words.length / chunkCount);
  const rows: string[] = [];
  for (let i = 0; i < words.length; i += perChunk) {
    rows.push(words.slice(i, i + perChunk).join(' '));
  }

  const palette = ['#fb7185', '#2dd4bf', '#ffffff', s.secondaryColor || '#f472b6'];
  const dur = Math.max(0.4, activeLine.endTime - activeLine.startTime);
  const elapsed = t - activeLine.startTime;
  const exitAlpha = clamp01((activeLine.endTime - t) / 0.25);
  const fontPx = Math.max(54, s.fontSize * 1.18) * sc;
  const lineH = fontPx * 1.26;
  const startY = h / 2 - ((rows.length - 1) * lineH) / 2;

  ctx.save();
  ctx.font = `700 ${fontPx}px ${s.fontFamily}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  rows.forEach((rowText, idx) => {
    const delay = idx * Math.min(0.28, (dur * 0.45) / Math.max(1, rows.length));
    const p = clamp01((elapsed - delay) / 0.36);
    const bounce = easeOutBack(p);
    const col = palette[idx % palette.length];

    ctx.save();
    ctx.globalAlpha = clamp01(p * 1.6) * exitAlpha;
    ctx.translate(w / 2, startY + idx * lineH + (1 - bounce) * 28 * sc);
    ctx.scale(0.88 + 0.12 * bounce + audio.bass * 0.03, 0.88 + 0.12 * bounce + audio.bass * 0.03);
    ctx.fillStyle = col;
    ctx.shadowColor = col;
    ctx.shadowBlur = 18 * sc;
    ctx.fillText(rowText, 0, 0);
    ctx.restore();
  });

  ctx.restore();
}

function renderLiquidPinkPaint(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  project: ProjectData,
  audio: AudioAnalysisFrame,
  imageCache: ImageCache,
  activeLine: LyricLine | null
) {
  const s = project.settings;
  const sc = Math.min(w, h) / 1080;
  drawBottomLeftCoverCard(ctx, w, h, t, project, audio, imageCache, sc);
  drawMovableOverlayVisualizer(ctx, w, h, t, project, audio, sc);
  if (!activeLine) return;

  const elapsed = t - activeLine.startTime;
  const exitP = clamp01((activeLine.endTime - t) / 0.25);
  const enter = easeOutBack(clamp01(elapsed / 0.45));
  const paintColor = s.secondaryColor || '#ec4899';

  ctx.save();
  ctx.globalAlpha = clamp01(elapsed / 0.2) * exitP;
  ctx.translate(w / 2, h / 2);

  // Liquid wave organic stretch
  const stretchX = 1 + Math.sin(t * 4.5) * 0.035 + audio.bass * 0.04;
  const stretchY = 1 + Math.cos(t * 3.8) * 0.035;
  ctx.scale(enter * stretchX, enter * stretchY);

  const fontPx = Math.max(66, s.fontSize * 1.35) * sc;
  ctx.font = `900 ${fontPx}px ${s.fontFamily}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = paintColor;
  ctx.shadowColor = paintColor;
  ctx.shadowBlur = 24 * sc;

  const lines = wrapTextLines(ctx, activeLine.text.toUpperCase(), w * 0.72).slice(0, 3);
  const lineH = fontPx * 1.15;
  const topY = -((lines.length - 1) * lineH) / 2;
  lines.forEach((ln, i) => ctx.fillText(ln, 0, topY + i * lineH));

  // Organic liquid paint splash droplets & swoosh under text
  ctx.shadowBlur = 0;
  for (let i = 0; i < 8; i++) {
    const angle = i * 0.9 + Math.sin(t * 2 + i) * 0.2;
    const dist = (180 + (i % 3) * 70) * sc;
    const dx = Math.cos(angle) * dist * 1.5;
    const dy = Math.sin(angle) * dist * 0.75;
    const r = (4 + (i % 4) * 3) * sc * enter;
    ctx.beginPath();
    ctx.arc(dx, dy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function renderZoomPanKinetic(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  project: ProjectData,
  audio: AudioAnalysisFrame,
  imageCache: ImageCache,
  activeLine: LyricLine | null,
  bgVideo?: HTMLVideoElement | null
) {
  const s = project.settings;
  const sc = Math.min(w, h) / 1080;
  const bgImg = getBannerImage(project, imageCache) || getCoverImage(project, imageCache);
  const bgMedia: HTMLImageElement | HTMLVideoElement | undefined =
    bgVideo && bgVideo.readyState >= 2 ? bgVideo : bgImg;

  // Find last started lyric so camera NEVER snaps back to 0 during gaps
  let focusIdx = 0;
  for (let i = 0; i < project.lyrics.length; i++) {
    if (t >= project.lyrics[i].startTime) {
      focusIdx = i;
    } else {
      break;
    }
  }
  const focusLine = project.lyrics[focusIdx] || null;
  const focusElapsed = focusLine ? Math.max(0, t - focusLine.startTime) : 0;

  if (bgMedia) {
    const prevIdx = Math.max(0, focusIdx - 1);
    const waypoints = [
      [-0.14, -0.1],
      [0.14, -0.08],
      [0.12, 0.12],
      [-0.13, 0.1],
      [0.0, -0.12],
      [-0.15, 0.02],
      [0.15, 0.03],
    ];
    const [px, py] = waypoints[prevIdx % waypoints.length];
    const [nx, ny] = waypoints[focusIdx % waypoints.length];
    // Silky-smooth 1.3s camera glide + subtle continuous breathing drift
    const moveP = focusLine ? easeInOutQuart(clamp01(focusElapsed / 1.3)) : 1;
    const driftX = Math.sin(t * 0.28) * 0.025;
    const driftY = Math.cos(t * 0.23) * 0.02;
    const curX = px + (nx - px) * moveP + driftX;
    const curY = py + (ny - py) * moveP + driftY;
    const smoothZoom = 1.44 + Math.sin(t * 0.2) * 0.06;

    ctx.save();
    if (s.backgroundBlur > 0) {
      ctx.filter = `blur(${s.backgroundBlur * sc}px)`;
    }
    drawCoverMedia(ctx, bgMedia, 0, 0, w, h, smoothZoom, curX * w, curY * h);
    ctx.restore();

    if (s.backgroundDim > 0) {
      ctx.save();
      ctx.globalAlpha = clamp01(s.backgroundDim);
      ctx.fillStyle = s.backgroundOverlayColor || '#000000';
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }

    // Rich radial vignette
    const vig = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.22, w / 2, h / 2, Math.max(w, h) * 0.72);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(0,0,0,0.82)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);
  }

  drawBottomLeftCoverCard(ctx, w, h, t, project, audio, imageCache, sc);
  drawMovableOverlayVisualizer(ctx, w, h, t, project, audio, sc);
  if (!activeLine) return;

  const elapsed = Math.max(0, t - activeLine.startTime);
  const words = activeLine.text.split(/\s+/).filter(Boolean);
  const dur = Math.max(0.5, activeLine.endTime - activeLine.startTime);
  const lyricElapsed = elapsed - 0.18;
  if (lyricElapsed < 0) return;
  const exitAlpha = clamp01((activeLine.endTime - t) / 0.24);
  const fontPx = Math.max(54, s.fontSize * 1.12) * sc;

  ctx.save();
  ctx.font = `900 ${fontPx}px ${s.fontFamily}`;
  ctx.textBaseline = 'middle';

  const maxW = w * 0.8;
  const spaceW = ctx.measureText(' ').width;
  const lines: string[][] = [];
  let curLine: string[] = [];
  let curW = 0;
  for (const wd of words) {
    const ww = ctx.measureText(wd.toUpperCase()).width;
    if (curW + ww > maxW && curLine.length > 0) {
      lines.push(curLine);
      curLine = [wd];
      curW = ww + spaceW;
    } else {
      curLine.push(wd);
      curW += ww + spaceW;
    }
  }
  if (curLine.length > 0) lines.push(curLine);

  const lineH = fontPx * 1.15;
  const startY = h / 2 - ((lines.length - 1) * lineH) / 2;
  let globalIdx = 0;

  lines.forEach((lineWords, li) => {
    const totalW = lineWords.reduce((acc, wd, i) => acc + ctx.measureText(wd.toUpperCase()).width + (i > 0 ? spaceW : 0), 0);
    let cx = w / 2 - totalW / 2;
    const ly = startY + li * lineH;

    lineWords.forEach((wd) => {
      const up = wd.toUpperCase();
      const delay = (globalIdx / Math.max(1, words.length)) * Math.min(Math.max(0.2, dur - 0.35) * 0.65, 1.4);
      const p = easeOutBack(clamp01((lyricElapsed - delay) / 0.28));

      ctx.save();
      ctx.globalAlpha = clamp01(p * 1.5) * exitAlpha;
      ctx.fillStyle = s.textColor || '#22c55e';
      ctx.shadowColor = s.textColor || '#22c55e';
      ctx.shadowBlur = 22 * sc;
      ctx.textAlign = 'left';
      ctx.fillText(up, cx, ly + (1 - p) * 20 * sc);
      ctx.restore();

      cx += ctx.measureText(up).width + spaceW;
      globalIdx += 1;
    });
  });

  ctx.restore();
}

function renderCenterDiscRing(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  project: ProjectData,
  audio: AudioAnalysisFrame,
  imageCache: ImageCache,
  activeLine: LyricLine | null
) {
  const s = project.settings;
  const sc = Math.min(w, h) / 1080;
  const coverImg = getCoverImage(project, imageCache);
  const cx = w / 2;
  const cy = h * 0.42;
  const discR = Math.min(w, h) * 0.17 * (1 + audio.bass * 0.045);

  // Ambient screen-wide drifting particles
  ctx.save();
  ctx.fillStyle = s.visualizerColor || '#ffffff';
  for (let i = 0; i < 65; i++) {
    const px = ((Math.sin(i * 73.1 + t * 0.16) * 0.5 + 0.5) * w + t * 18 * (i % 2 === 0 ? 1 : -1)) % w;
    const py = ((Math.cos(i * 41.9 - t * 0.22) * 0.5 + 0.5) * h) % h;
    const r = (1.8 + (i % 3) + audio.bass * 3.5) * sc;
    ctx.globalAlpha = 0.2 + audio.mid * 0.5;
    ctx.beginPath();
    ctx.arc(px < 0 ? px + w : px, py < 0 ? py + h : py, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // 360° Circular Spectrum Ring around the Center Disc
  if (s.visualizerEnabled) {
    const ringR = discR + 18 * sc;
    const count = 72;
    ctx.save();
    ctx.strokeStyle = s.visualizerColor || '#a855f7';
    ctx.lineWidth = 5 * sc;
    ctx.lineCap = 'round';
    ctx.shadowColor = s.visualizerColor || '#a855f7';
    ctx.shadowBlur = 16 * sc;
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 - Math.PI / 2;
      const binVal = (audio.bins[Math.floor((i / count) * 76)] || 0) / 255;
      const idle = 0.1 + 0.05 * Math.sin(t * 3 + i * 0.4);
      const len = 8 * sc + Math.max(idle, binVal) * 85 * sc;
      ctx.globalAlpha = 0.45 + binVal * 0.55;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang) * ringR, cy + Math.sin(ang) * ringR);
      ctx.lineTo(cx + Math.cos(ang) * (ringR + len), cy + Math.sin(ang) * (ringR + len));
      ctx.stroke();
    }
    ctx.restore();
  }

  // Center Circular Cover or Rotating Disc
  const cStyle = s.coverStyle || 'turntable-disc';
  if (cStyle === 'cover-only') {
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.65)';
    ctx.shadowBlur = 28 * sc;
    ctx.beginPath();
    ctx.arc(cx, cy, discR, 0, Math.PI * 2);
    ctx.fillStyle = '#18181b';
    ctx.fill();
    ctx.clip();
    if (coverImg) drawCoverImage(ctx, coverImg, cx - discR, cy - discR, discR * 2, discR * 2);
    ctx.restore();
  } else {
    const discVariant = cStyle === 'cd-jewel' ? 'cd' : cStyle === 'floating-vinyl-glow' ? 'neon-vinyl' : 'vinyl';
    drawSpinningVinylDisc(ctx, cx, cy, discR, t, coverImg, sc, discVariant, s.visualizerColor, audio.bass);
  }

  // Song Title & Artist below ring
  const titleY = cy + discR + 108 * sc;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 ${30 * sc}px ${s.fontFamily}`;
  ctx.fillText(s.songTitle, cx, titleY);
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.font = `500 ${20 * sc}px ${s.fontFamily}`;
  ctx.fillText(s.artistName, cx, titleY + 32 * sc);
  ctx.restore();

  // Smooth Centered Lyrics at Bottom
  if (activeLine) {
    const elapsed = t - activeLine.startTime;
    const exitP = clamp01((activeLine.endTime - t) / 0.25);
    const alpha = Math.min(clamp01(elapsed / 0.25), exitP);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = s.textColor || '#ffffff';
    ctx.font = `700 ${Math.max(40, s.fontSize * 0.85) * sc}px ${s.fontFamily}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0,0,0,0.8)';
    ctx.shadowBlur = 18 * sc;
    ctx.fillText(activeLine.text, cx, h * 0.88, w * 0.85);
    ctx.restore();
  }
}

function renderStarryBlockLyrics(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  project: ProjectData,
  audio: AudioAnalysisFrame,
  imageCache: ImageCache,
  activeLine: LyricLine | null
) {
  const s = project.settings;
  const sc = Math.min(w, h) / 1080;

  // Deep starry night sky (Image 6)
  ctx.save();
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 120; i++) {
    const sx = ((Math.sin(i * 43.17) * 0.5 + 0.5) * w + t * (4 + (i % 5))) % w;
    const sy = ((Math.cos(i * 91.73) * 0.5 + 0.5) * h) % h;
    ctx.globalAlpha = 0.2 + 0.65 * (0.5 + 0.5 * Math.sin(t * 2.5 + i));
    ctx.beginPath();
    ctx.arc(sx, sy, (1 + (i % 3) * 0.8) * sc, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  drawBottomLeftCoverCard(ctx, w, h, t, project, audio, imageCache, sc);
  drawMovableOverlayVisualizer(ctx, w, h, t, project, audio, sc);
  if (!activeLine) return;

  const words = activeLine.text.split(/\s+/).filter(Boolean);
  const rows: string[][] = [];
  for (let i = 0; i < words.length; i += 2) {
    rows.push(words.slice(i, i + 2));
  }

  const elapsed = t - activeLine.startTime;
  const exitAlpha = clamp01((activeLine.endTime - t) / 0.25);
  const fontPx = Math.max(58, s.fontSize * 1.2) * sc;
  const lineH = fontPx * 1.12;
  const startY = h / 2 - ((rows.length - 1) * lineH) / 2;
  const accentCol = s.secondaryColor || '#ef4444';

  ctx.save();
  ctx.font = `800 ${fontPx}px ${s.fontFamily}`;
  ctx.textBaseline = 'middle';

  let wordIdx = 0;
  rows.forEach((pair, rIdx) => {
    const spaceW = ctx.measureText(' ').width;
    const totalW = pair.reduce((acc, wd, i) => acc + ctx.measureText(wd).width + (i > 0 ? spaceW : 0), 0);
    let cx = w / 2 - totalW / 2;
    const ry = startY + rIdx * lineH;

    pair.forEach((wd) => {
      const delay = wordIdx * 0.1;
      const p = easeOutBack(clamp01((elapsed - delay) / 0.32));
      ctx.save();
      ctx.globalAlpha = clamp01(p * 1.5) * exitAlpha;
      ctx.fillStyle = wordIdx % 2 === 1 ? accentCol : s.textColor || '#ffffff';
      ctx.textAlign = 'left';
      ctx.fillText(wd, cx, ry + (1 - p) * 20 * sc);
      ctx.restore();
      cx += ctx.measureText(wd).width + spaceW;
      wordIdx += 1;
    });
  });

  ctx.restore();
}

function renderFloatingWordLyrics(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  project: ProjectData,
  audio: AudioAnalysisFrame,
  imageCache: ImageCache,
  activeLine: LyricLine | null
) {
  const s = project.settings;
  const sc = Math.min(w, h) / 1080;

  drawBottomLeftCoverCard(ctx, w, h, t, project, audio, imageCache, sc);
  drawMovableOverlayVisualizer(ctx, w, h, t, project, audio, sc);
  if (!activeLine) return;

  const words = activeLine.text.split(/\s+/).filter(Boolean);
  const dur = Math.max(0.4, activeLine.endTime - activeLine.startTime);
  const elapsed = t - activeLine.startTime;
  const exitAlpha = clamp01((activeLine.endTime - t) / 0.28);
  const fontPx = Math.max(52, s.fontSize * 1.1) * sc;

  ctx.save();
  ctx.font = `600 ${fontPx}px ${s.fontFamily}`;
  ctx.textBaseline = 'middle';

  // Wrap words into lines
  const maxW = w * 0.76;
  const spaceW = ctx.measureText(' ').width;
  const lines: string[][] = [];
  let curLine: string[] = [];
  let curW = 0;
  for (const wd of words) {
    const ww = ctx.measureText(wd).width;
    if (curW + ww > maxW && curLine.length > 0) {
      lines.push(curLine);
      curLine = [wd];
      curW = ww + spaceW;
    } else {
      curLine.push(wd);
      curW += ww + spaceW;
    }
  }
  if (curLine.length > 0) lines.push(curLine);

  const lineH = fontPx * 1.35;
  const startY = h / 2 - ((lines.length - 1) * lineH) / 2;
  let globalWordIdx = 0;

  lines.forEach((lineWords, li) => {
    const totalW = lineWords.reduce((acc, wd, i) => acc + ctx.measureText(wd).width + (i > 0 ? spaceW : 0), 0);
    let cx = w / 2 - totalW / 2;
    const ly = startY + li * lineH;

    lineWords.forEach((wd) => {
      const wordDelay = (globalWordIdx / Math.max(1, words.length)) * Math.min(dur * 0.65, 1.8);
      const p = clamp01((elapsed - wordDelay) / 0.35);
      const ease = easeOutExpo(p);
      const floatY = Math.sin(t * 2.2 + globalWordIdx * 0.85) * 7 * sc;
      const floatX = Math.cos(t * 1.6 + globalWordIdx * 0.6) * 3 * sc;

      ctx.save();
      ctx.globalAlpha = ease * exitAlpha;
      ctx.fillStyle = s.textColor || '#ffffff';
      ctx.shadowColor = 'rgba(0,0,0,0.75)';
      ctx.shadowBlur = 18 * sc;
      ctx.textAlign = 'left';
      ctx.fillText(wd, cx + floatX, ly + floatY + (1 - ease) * 18 * sc);
      ctx.restore();

      cx += ctx.measureText(wd).width + spaceW;
      globalWordIdx += 1;
    });
  });

  ctx.restore();
}

export function render2DFrame(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  project: ProjectData,
  audio: AudioAnalysisFrame,
  imageCache: ImageCache,
  bgVideo?: HTMLVideoElement | null
) {
  ctx.clearRect(0, 0, w, h);

  const tid = project.templateId;
  const s = project.settings;
  const sc = w / 1920;
  const activeIdx = findActiveLyric(project.lyrics, t);
  const activeLine = activeIdx >= 0 ? project.lyrics[activeIdx] : null;

  if (tid === 'vinyl-editorial') {
    renderVinylEditorial(ctx, w, h, t, project, audio, imageCache, activeLine);
    drawVisualizer(ctx, w, h, t, project, audio);
    return;
  }

  drawBackground(ctx, w, h, t, project, audio, imageCache, bgVideo);

  if (tid === 'misty-album') {
    renderMistyAlbum(ctx, w, h, t, project, audio, imageCache, activeLine);
    drawVisualizer(ctx, w, h, t, project, audio);
    return;
  }

  if (tid === 'apple-scroll') {
    renderAppleScroll(ctx, w, h, t, project, audio, imageCache);
    drawYouTubeOverlay(ctx, w, h, t, project, audio, imageCache, sc);
    return;
  }

  if (tid === 'lofi-chill-card') {
    renderLofiChillCard(ctx, w, h, t, project, audio, imageCache, activeLine);
    drawYouTubeOverlay(ctx, w, h, t, project, audio, imageCache, sc);
    return;
  }

  if (tid === 'colorful-brush-stack') {
    renderColorfulBrushStack(ctx, w, h, t, project, audio, imageCache, activeLine);
    drawYouTubeOverlay(ctx, w, h, t, project, audio, imageCache, sc);
    return;
  }

  if (tid === 'liquid-pink-paint') {
    renderLiquidPinkPaint(ctx, w, h, t, project, audio, imageCache, activeLine);
    drawYouTubeOverlay(ctx, w, h, t, project, audio, imageCache, sc);
    return;
  }

  if (tid === 'zoom-pan-kinetic') {
    renderZoomPanKinetic(ctx, w, h, t, project, audio, imageCache, activeLine, bgVideo);
    drawYouTubeOverlay(ctx, w, h, t, project, audio, imageCache, sc);
    return;
  }

  if (tid === 'starry-block-lyrics') {
    renderStarryBlockLyrics(ctx, w, h, t, project, audio, imageCache, activeLine);
    drawYouTubeOverlay(ctx, w, h, t, project, audio, imageCache, sc);
    return;
  }

  if (tid === 'center-disc-ring') {
    renderCenterDiscRing(ctx, w, h, t, project, audio, imageCache, activeLine);
    drawYouTubeOverlay(ctx, w, h, t, project, audio, imageCache, sc);
    return;
  }

  if (tid === 'floating-word-lyrics') {
    renderFloatingWordLyrics(ctx, w, h, t, project, audio, imageCache, activeLine);
    drawYouTubeOverlay(ctx, w, h, t, project, audio, imageCache, sc);
    return;
  }

  if (tid === 'kinetic-90') {
    renderKinetic90(ctx, w, h, t, project, audio, activeLine);
    drawMovableOverlayVisualizer(ctx, w, h, t, project, audio, sc);
    drawYouTubeOverlay(ctx, w, h, t, project, audio, imageCache, sc);
    return;
  }

  if (tid === 'kinetic-slam') {
    renderKineticSlam(ctx, w, h, t, project, audio, activeLine);
    drawMovableOverlayVisualizer(ctx, w, h, t, project, audio, sc);
    drawYouTubeOverlay(ctx, w, h, t, project, audio, imageCache, sc);
    return;
  }

  if (tid === 'kinetic-elastic') {
    renderKineticElastic(ctx, w, h, t, project, audio, activeLine);
    drawMovableOverlayVisualizer(ctx, w, h, t, project, audio, sc);
    drawYouTubeOverlay(ctx, w, h, t, project, audio, imageCache, sc);
    return;
  }

  if (tid === 'kinetic-split') {
    renderKineticSplit(ctx, w, h, t, project, activeLine);
    drawMovableOverlayVisualizer(ctx, w, h, t, project, audio, sc);
    drawYouTubeOverlay(ctx, w, h, t, project, audio, imageCache, sc);
    return;
  }

  if (tid === 'kinetic-type-wall') {
    renderKineticTypeWall(ctx, w, h, t, project, activeIdx);
    drawMovableOverlayVisualizer(ctx, w, h, t, project, audio, sc);
    drawYouTubeOverlay(ctx, w, h, t, project, audio, imageCache, sc);
    return;
  }

  if (tid === 'handwritten-doodle') {
    renderHandwrittenDoodle(ctx, w, h, t, project, activeLine);
    drawBottomLeftCoverCard(ctx, w, h, t, project, audio, imageCache, sc);
    drawMovableOverlayVisualizer(ctx, w, h, t, project, audio, sc);
    drawYouTubeOverlay(ctx, w, h, t, project, audio, imageCache, sc);
    return;
  }

  // Album artwork / blurred card cover
  if (tid === 'album-artwork-viz' || tid === 'blurred-background' || tid === 'circular-spectrum') {
    const coverImg = getCoverImage(project, imageCache);
    const size = Math.min(w, h) * 0.27 * (1 + audio.bass * 0.06);
    const cx = w / 2 - size / 2;
    const cy = tid === 'circular-spectrum' ? h / 2 - size / 2 : h * 0.19;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.75)';
    ctx.shadowBlur = 32 * sc;
    ctx.beginPath();
    if (tid === 'circular-spectrum') ctx.arc(w / 2, h / 2, size * 0.5, 0, Math.PI * 2);
    else ctx.roundRect(cx, cy, size, size, 18 * sc);
    ctx.clip();
    if (coverImg) drawCoverImage(ctx, coverImg, cx, cy, size, size);
    else {
      ctx.fillStyle = '#27272a';
      ctx.fillRect(cx, cy, size, size);
    }
    ctx.restore();
  }

  drawVisualizer(ctx, w, h, t, project, audio);

  // Standard / Neon / Glitch / Word Highlight / Slow-Zoom Lyrics
  if (activeLine) {
    const elapsed = t - activeLine.startTime;
    const remaining = activeLine.endTime - t;
    const animDur = Math.max(0.15, s.animationDuration / s.animationSpeed);
    const enterP = clamp01(elapsed / animDur);
    const exitP = clamp01(remaining / Math.min(0.3, animDur));
    const opacity = Math.min(enterP, exitP);

    const posX = w / 2 + (s.textPositionX / 100) * (w * 0.4);
    const posY =
      tid === 'album-artwork-viz' || tid === 'blurred-background'
        ? h * 0.66
        : tid === 'circular-spectrum'
        ? h * 0.84
        : h / 2 + (s.textPositionY / 100) * (h * 0.4);

    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.font = `${s.fontWeight} ${s.fontSize * sc}px ${s.fontFamily}`;
    ctx.textAlign = s.textAlign;
    ctx.textBaseline = 'middle';

    if (s.useGradient) {
      const grad = ctx.createLinearGradient(posX - 300 * sc, posY, posX + 300 * sc, posY);
      grad.addColorStop(0, s.textColor);
      grad.addColorStop(0.5, s.secondaryColor);
      grad.addColorStop(1, s.textColor);
      ctx.fillStyle = grad;
    } else {
      ctx.fillStyle = s.textColor;
    }

    if (tid === 'kinetic-neon-pulse' || s.glowIntensity > 0) {
      const glow = tid === 'kinetic-neon-pulse' ? 32 + audio.bass * 22 : s.glowIntensity;
      ctx.shadowColor = s.glowColor;
      ctx.shadowBlur = glow * sc;
    } else if (s.textShadowBlur > 0) {
      ctx.shadowColor = s.textShadowColor;
      ctx.shadowBlur = s.textShadowBlur * sc;
    }

    if (tid === 'kinetic-glitch-pro') {
      const jitter = audio.bass > 0.32 ? Math.sin(t * 95) * 14 * sc : Math.sin(t * 42) * 3 * sc;
      ctx.save();
      ctx.fillStyle = '#00ffff';
      ctx.globalAlpha = 0.7 * opacity;
      ctx.fillText(activeLine.text, posX - jitter, posY);
      ctx.fillStyle = '#ff0055';
      ctx.fillText(activeLine.text, posX + jitter, posY);
      ctx.restore();
    }

    if (tid === 'word-highlight' && activeLine.words && activeLine.words.length > 0) {
      const spaceW = ctx.measureText(' ').width;
      const totalW = activeLine.words.reduce((acc, wd, i) => acc + ctx.measureText(wd.text).width + (i > 0 ? spaceW : 0), 0);
      let cursorX = posX - totalW / 2;
      ctx.textAlign = 'left';
      for (const wd of activeLine.words) {
        ctx.fillStyle = t >= wd.startTime ? s.secondaryColor : 'rgba(255,255,255,0.45)';
        ctx.fillText(wd.text, cursorX, posY);
        cursorX += ctx.measureText(wd.text).width + spaceW;
      }
    } else {
      const wrapped = wrapTextLines(ctx, activeLine.text, w * 0.8);
      const lineH = s.fontSize * 1.24 * sc;
      const startY = posY - ((wrapped.length - 1) * lineH) / 2;
      wrapped.forEach((wl, idx) => ctx.fillText(wl, posX, startY + idx * lineH));
    }

    ctx.restore();
  }

  // Cinematic letterbox bars for cinematic-audio-viz
  if (tid === 'cinematic-audio-viz') {
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, w, h * 0.09);
    ctx.fillRect(0, h * 0.91, w, h * 0.09);
  }

  // Vignette
  if (s.vignette > 0) {
    const vig = ctx.createRadialGradient(w / 2, h / 2, w * 0.25, w / 2, h / 2, w * 0.72);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, `rgba(0,0,0,${clamp01(s.vignette)})`);
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);
  }
}
