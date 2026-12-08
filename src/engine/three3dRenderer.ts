import * as THREE from 'three';
import { AudioAnalysisFrame, LyricLine, ProjectData } from '../types';

interface WordChunk {
  text: string;
  startTime: number;
  endTime: number;
  index: number;
}

function clamp01(v: number) {
  return Math.max(0, Math.min(1, v));
}

function easeOutCubic(t: number) {
  return 1 - Math.pow(1 - clamp01(t), 3);
}

function buildTextTexture(
  text: string,
  settings: ProjectData['settings'],
  variant: 'standard' | 'metallic' | 'chrome' | 'glass' | 'iso-top' | 'iso-left' | 'iso-right' = 'standard'
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  if (variant.startsWith('iso-')) {
    ctx.fillStyle = variant === 'iso-top' ? '#09090b' : variant === 'iso-left' ? '#111115' : '#050507';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 6;
    ctx.strokeRect(6, 6, canvas.width - 12, canvas.height - 12);
  }

  const fontSize = Math.min(124, Math.max(64, settings.fontSize * 1.35));
  ctx.font = `${settings.fontWeight} ${fontSize}px ${settings.fontFamily}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (variant === 'metallic') {
    const grad = ctx.createLinearGradient(0, 120, 0, 390);
    grad.addColorStop(0, '#fef08a');
    grad.addColorStop(0.45, '#f59e0b');
    grad.addColorStop(0.55, '#78350f');
    grad.addColorStop(1, '#fde047');
    ctx.fillStyle = grad;
  } else if (variant === 'chrome') {
    const grad = ctx.createLinearGradient(0, 120, 0, 390);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.45, '#94a3b8');
    grad.addColorStop(0.5, '#1e293b');
    grad.addColorStop(0.55, '#e2e8f0');
    grad.addColorStop(1, '#ffffff');
    ctx.fillStyle = grad;
  } else if (variant === 'glass') {
    ctx.fillStyle = 'rgba(207, 250, 254, 0.88)';
    ctx.shadowColor = '#22d3ee';
    ctx.shadowBlur = 24;
  } else if (settings.useGradient) {
    const grad = ctx.createLinearGradient(150, 0, 874, 0);
    grad.addColorStop(0, settings.textColor);
    grad.addColorStop(1, settings.secondaryColor);
    ctx.fillStyle = grad;
  } else {
    ctx.fillStyle = settings.textColor;
  }

  if (settings.glowIntensity > 0) {
    ctx.shadowColor = settings.glowColor;
    ctx.shadowBlur = settings.glowIntensity;
  }

  // Wrap text into up to 2 lines
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const test = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(test).width > 900 && cur) {
      lines.push(cur);
      cur = w;
    } else {
      cur = test;
    }
  }
  if (cur) lines.push(cur);

  const lineH = fontSize * 1.15;
  const startY = canvas.height / 2 - ((lines.length - 1) * lineH) / 2;
  lines.slice(0, 3).forEach((ln, idx) => {
    if (settings.outlineWidth > 0) {
      ctx.lineWidth = settings.outlineWidth * 1.5;
      ctx.strokeStyle = settings.outlineColor;
      ctx.strokeText(ln, canvas.width / 2, startY + idx * lineH);
    }
    ctx.fillText(ln, canvas.width / 2, startY + idx * lineH);
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  tex.anisotropy = 4;
  return tex;
}

function getChunksForLyric(line: LyricLine, wordsPerChunk: number): WordChunk[] {
  const words = line.text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const chunkSize = Math.max(1, Math.min(5, wordsPerChunk));
  const chunks: WordChunk[] = [];
  const totalDur = Math.max(0.4, line.endTime - line.startTime);
  const numChunks = Math.ceil(words.length / chunkSize);
  const step = totalDur / numChunks;

  for (let i = 0; i < numChunks; i++) {
    const slice = words.slice(i * chunkSize, (i + 1) * chunkSize).join(' ');
    const wStart =
      line.words && line.words[i * chunkSize]
        ? line.words[i * chunkSize].startTime
        : line.startTime + i * step;
    const lastWordIdx = Math.min(words.length - 1, (i + 1) * chunkSize - 1);
    const wEnd =
      line.words && line.words[lastWordIdx]
        ? line.words[lastWordIdx].endTime
        : line.startTime + (i + 1) * step;

    chunks.push({
      text: slice,
      startTime: wStart,
      endTime: Math.max(wStart + 0.25, wEnd),
      index: i,
    });
  }
  return chunks;
}

export class Three3DRenderer {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private keyLight: THREE.DirectionalLight;
  private rimLight: THREE.PointLight;
  private ambientLight: THREE.AmbientLight;
  private particlePoints: THREE.Points;
  private gridHelper: THREE.GridHelper;
  private isoCube: THREE.Mesh | null = null;
  private textGroup: THREE.Group;

  private textureCache = new Map<string, THREE.CanvasTexture>();
  private lastSettingsHash = '';

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      preserveDrawingBuffer: true, // Required for deterministic MP4 frame capture
    });
    this.renderer.setPixelRatio(1);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2('#05060b', 0.045);

    this.camera = new THREE.PerspectiveCamera(52, 16 / 9, 0.1, 100);
    this.camera.position.set(0, 0, 8);

    this.ambientLight = new THREE.AmbientLight('#ffffff', 0.75);
    this.scene.add(this.ambientLight);

    this.keyLight = new THREE.DirectionalLight('#ffffff', 1.8);
    this.keyLight.position.set(5, 6, 8);
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.PointLight('#8b5cf6', 4.5, 30);
    this.rimLight.position.set(-5, -2, 4);
    this.scene.add(this.rimLight);

    this.textGroup = new THREE.Group();
    this.scene.add(this.textGroup);

    // 3D Particle Starfield
    const count = 420;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 28;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 18;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 28 - 4;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const pMat = new THREE.PointsMaterial({
      color: '#a855f7',
      size: 0.09,
      transparent: true,
      opacity: 0.75,
    });
    this.particlePoints = new THREE.Points(pGeo, pMat);
    this.scene.add(this.particlePoints);

    // Subtle 3D Grid (used for Isometric 3D Block & Perspective 3D)
    this.gridHelper = new THREE.GridHelper(36, 36, '#3f3f46', '#18181b');
    this.gridHelper.position.y = -4.2;
    this.scene.add(this.gridHelper);
  }

  private getTexture(text: string, settings: ProjectData['settings'], variant: Parameters<typeof buildTextTexture>[2]) {
    const key = `${text}|${variant}|${settings.fontFamily}|${settings.textColor}|${settings.secondaryColor}|${settings.useGradient}`;
    const existing = this.textureCache.get(key);
    if (existing) return existing;
    if (this.textureCache.size > 40) {
      const first = this.textureCache.keys().next().value;
      if (first) {
        this.textureCache.get(first)?.dispose();
        this.textureCache.delete(first);
      }
    }
    const tex = buildTextTexture(text, settings, variant);
    this.textureCache.set(key, tex);
    return tex;
  }

  private clearTextGroup() {
    while (this.textGroup.children.length > 0) {
      const child = this.textGroup.children[0];
      this.textGroup.remove(child);
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
        if (Array.isArray(child.material)) child.material.forEach((m) => m.dispose());
        else child.material.dispose();
      }
    }
    if (this.isoCube) {
      this.isoCube = null;
    }
  }

  private buildExtrudedWordSlab(
    text: string,
    settings: ProjectData['settings'],
    variant: Parameters<typeof buildTextTexture>[2]
  ): THREE.Group {
    const group = new THREE.Group();
    const tex = this.getTexture(text, settings, variant);
    const depth = Math.max(0.08, settings.depth3D * 0.75);
    const layers = 8;

    // Back extruded depth layers for genuine 3D silhouette & bevel
    const sideColor =
      variant === 'metallic'
        ? '#92400e'
        : variant === 'chrome'
        ? '#475569'
        : variant === 'glass'
        ? '#0891b2'
        : settings.secondaryColor;

    for (let i = 1; i <= layers; i++) {
      const z = -(i / layers) * depth;
      const geo = new THREE.PlaneGeometry(7.2, 3.6);
      const mat = new THREE.MeshStandardMaterial({
        map: tex,
        color: sideColor,
        transparent: true,
        opacity: variant === 'glass' ? 0.25 : 0.75 - (i / layers) * 0.35,
        metalness: variant === 'metallic' || variant === 'chrome' ? 0.85 : 0.3,
        roughness: variant === 'chrome' ? 0.15 : 0.4,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.z = z;
      group.add(mesh);
    }

    // Front hero face
    const frontGeo = new THREE.PlaneGeometry(7.2, 3.6);
    const frontMat = new THREE.MeshStandardMaterial({
      map: tex,
      transparent: true,
      opacity: variant === 'glass' ? 0.85 : 1,
      metalness: variant === 'metallic' || variant === 'chrome' ? 0.7 : 0.15,
      roughness: variant === 'chrome' ? 0.1 : 0.3,
      emissive: new THREE.Color(settings.glowIntensity > 0 ? settings.glowColor : '#111111'),
      emissiveIntensity: settings.glowIntensity > 0 ? 0.55 : 0.12,
    });
    const frontMesh = new THREE.Mesh(frontGeo, frontMat);
    frontMesh.position.z = 0.02;
    group.add(frontMesh);

    return group;
  }

  render(width: number, height: number, t: number, project: ProjectData, audio: AudioAnalysisFrame) {
    if (this.renderer.domElement.width !== width || this.renderer.domElement.height !== height) {
      this.renderer.setSize(width, height, false);
    }
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();

    const s = project.settings;
    const tid = project.templateId;

    // Background & Fog
    this.scene.background = new THREE.Color(s.backgroundGradientStart || '#06070c');
    this.scene.fog = new THREE.FogExp2(s.backgroundGradientStart || '#06070c', tid === 'spatial-kinetic-3d' ? 0.055 : 0.035);

    // Lighting & Particles reactivity
    this.rimLight.color.set(s.visualizerColor || '#8b5cf6');
    this.rimLight.intensity = 3.5 + audio.bass * 6.0;
    this.particlePoints.rotation.y = t * 0.08 * s.animationSpeed;
    this.particlePoints.rotation.x = Math.sin(t * 0.15) * 0.1;
    (this.particlePoints.material as THREE.PointsMaterial).color.set(s.visualizerColor);
    (this.particlePoints.material as THREE.PointsMaterial).size = 0.07 + audio.bass * 0.09;

    this.gridHelper.visible = tid === 'isometric-3d-block' || tid === 'perspective-3d';

    // Find active lyric
    const activeLine = project.lyrics.find((l) => t >= l.startTime && t <= l.endTime) || null;
    this.clearTextGroup();

    // Camera base angle
    const camAngleRad = (s.spatialCameraAngle * Math.PI) / 180;
    const speed = s.animationSpeed;

    if (tid === 'isometric-3d-block') {
      // Isometric 3D Block (Image 6: IsoTitles 3D Block)
      const phrase = activeLine ? activeLine.text.toUpperCase() : s.songTitle.toUpperCase();
      const words = phrase.split(/\s+/);
      const topText = words.slice(0, Math.ceil(words.length / 3)).join(' ') || phrase;
      const leftText = words.slice(Math.ceil(words.length / 3), Math.ceil((2 * words.length) / 3)).join(' ') || s.artistName.toUpperCase();
      const rightText = words.slice(Math.ceil((2 * words.length) / 3)).join(' ') || s.albumLabel;

      const tTop = this.getTexture(topText, s, 'iso-top');
      const tLeft = this.getTexture(leftText, s, 'iso-left');
      const tRight = this.getTexture(rightText, s, 'iso-right');

      const materials = [
        new THREE.MeshStandardMaterial({ map: tRight, roughness: 0.4 }),
        new THREE.MeshStandardMaterial({ map: tLeft, roughness: 0.4 }),
        new THREE.MeshStandardMaterial({ map: tTop, roughness: 0.3 }),
        new THREE.MeshStandardMaterial({ color: '#09090b' }),
        new THREE.MeshStandardMaterial({ map: tLeft, roughness: 0.4 }),
        new THREE.MeshStandardMaterial({ map: tRight, roughness: 0.4 }),
      ];

      const cubeSize = 3.2 * (0.85 + s.depth3D * 0.3 + audio.bass * 0.08);
      const cube = new THREE.Mesh(new THREE.BoxGeometry(cubeSize, cubeSize, cubeSize), materials);
      cube.rotation.x = 0.55 + Math.sin(t * 0.7 * speed) * 0.18 + (s.rotation3DX * Math.PI) / 180;
      cube.rotation.y = -0.68 + t * 0.35 * speed + (s.rotation3DY * Math.PI) / 180;
      cube.rotation.z = (s.rotation3DZ * Math.PI) / 180;
      this.textGroup.add(cube);

      this.camera.position.set(Math.sin(camAngleRad) * 2.5, 1.4, 8.2);
      this.camera.lookAt(0, 0, 0);
    } else if (tid === 'spatial-kinetic-3d' && activeLine) {
      // ── 3D SPATIAL KINETIC TYPOGRAPHY LYRICS EFFECT ──
      const chunks = getChunksForLyric(activeLine, s.spatialWordsPerChunk || 3);
      const activeChunkIdx = chunks.findIndex((c) => t >= c.startTime && t <= c.endTime);
      const focusIdx = activeChunkIdx >= 0 ? activeChunkIdx : 0;

      // Render current chunk + incoming/outgoing neighbor for continuous spatial flow
      chunks.forEach((chunk, idx) => {
        if (Math.abs(idx - focusIdx) > 1) return;
        const dur = Math.max(0.3, chunk.endTime - chunk.startTime);
        const localP = (t - chunk.startTime) / dur; // <0 incoming, 0..1 active, >1 outgoing

        const slab = this.buildExtrudedWordSlab(chunk.text, s, 'standard');

        // Alternating 3D entrance axes per chunk index
        const axisSeed = chunk.index % 4;
        const dirSign = chunk.index % 2 === 0 ? 1 : -1;
        const moveMode = s.spatialMovementDir;

        let x = 0;
        let y = 0;
        let z = 0;
        let rx = (s.rotation3DX * Math.PI) / 180;
        let ry = (s.rotation3DY * Math.PI) / 180;
        let rz = (s.rotation3DZ * Math.PI) / 180;

        if (localP < 0) {
          // Approaching from off-axis depth
          const enterT = clamp01(1 + localP);
          const ease = easeOutCubic(enterT);
          x = (1 - ease) * dirSign * (axisSeed === 0 ? 6 : 2.5);
          y = (1 - ease) * (axisSeed === 1 ? 4.5 : -2);
          z = moveMode === 'recede' ? 5 * (1 - ease) : -10 * (1 - ease);
          ry += (1 - ease) * dirSign * 0.9;
          rx += (1 - ease) * 0.45;
        } else if (localP <= 1) {
          // Active cinematic drift toward/past camera
          const drift = localP;
          if (moveMode === 'approach') {
            z = -2.2 + drift * 4.2;
          } else if (moveMode === 'recede') {
            z = 2.2 - drift * 4.5;
          } else if (moveMode === 'orbit') {
            x = Math.sin(drift * Math.PI) * 1.4 * dirSign;
            z = Math.cos(drift * Math.PI) * 1.6;
          } else {
            // Alternating spatial motion
            x = (drift - 0.5) * 1.8 * dirSign;
            y = Math.sin(drift * Math.PI) * 0.45 * (axisSeed % 2 === 0 ? 1 : -1);
            z = -1.6 + drift * 3.8;
          }
          ry += Math.sin(drift * Math.PI) * 0.25 * dirSign;
          rx += Math.cos(drift * Math.PI) * 0.12;
          rz += (drift - 0.5) * 0.14 * dirSign;
        } else {
          // Exiting / rotating out of view
          const exitT = clamp01(localP - 1);
          x = exitT * -dirSign * 6.5;
          y = exitT * 3.5;
          z = moveMode === 'recede' ? -exitT * 10 : 2.2 + exitT * 6.5;
          ry -= exitT * dirSign * 1.2;
        }

        const scalePulse = 1 + audio.bass * 0.1;
        slab.scale.set(scalePulse, scalePulse, 1);
        slab.position.set(x, y, z);
        slab.rotation.set(rx, ry, rz);
        this.textGroup.add(slab);
      });

      // Dynamic sweeping camera
      this.camera.position.set(
        Math.sin(t * 0.55 * speed + camAngleRad) * 2.4,
        Math.cos(t * 0.4 * speed) * 0.9,
        7.4 + Math.sin(t * 0.35) * 0.8
      );
      this.camera.lookAt(0, 0, 0);
    } else if (activeLine) {
      // Other 3D Templates (extruded-3d, metallic-3d, chrome-3d, glass-3d, floating-3d, rotating-3d, perspective-3d, cinematic-3d)
      const variant =
        tid === 'metallic-3d'
          ? 'metallic'
          : tid === 'chrome-3d'
          ? 'chrome'
          : tid === 'glass-3d'
          ? 'glass'
          : 'standard';

      const slab = this.buildExtrudedWordSlab(activeLine.text, s, variant);
      const dur = Math.max(0.3, activeLine.endTime - activeLine.startTime);
      const p = clamp01((t - activeLine.startTime) / dur);

      let rx = (s.rotation3DX * Math.PI) / 180;
      let ry = (s.rotation3DY * Math.PI) / 180;
      let rz = (s.rotation3DZ * Math.PI) / 180;
      let z = 0;

      if (tid === 'rotating-3d') {
        ry += p * Math.PI * 2 * speed;
      } else if (tid === 'floating-3d') {
        slab.position.y = Math.sin(t * 1.8 * speed) * 0.5;
        rx += Math.sin(t * 1.1) * 0.12;
        ry += Math.cos(t * 0.9) * 0.2;
      } else if (tid === 'perspective-3d') {
        rx = -0.55;
        z = -2 + p * 4.5;
      } else if (tid === 'cinematic-3d') {
        z = -1.5 + easeOutCubic(p) * 2.5;
        ry += (p - 0.5) * 0.5;
      } else {
        ry += Math.sin(t * 1.2 * speed) * 0.25;
        rx += Math.cos(t * 0.9 * speed) * 0.1;
      }

      const bounce = 1 + audio.bass * 0.12;
      slab.scale.set(bounce, bounce, 1);
      slab.position.z = z;
      slab.rotation.set(rx, ry, rz);
      this.textGroup.add(slab);

      this.camera.position.set(Math.sin(camAngleRad) * 1.8, 0.3, 7.2);
      this.camera.lookAt(0, 0, 0);
    } else {
      // Idle title card when no lyric is active
      const slab = this.buildExtrudedWordSlab(s.songTitle, s, 'standard');
      slab.rotation.y = Math.sin(t * 0.6) * 0.22;
      this.textGroup.add(slab);
      this.camera.position.set(0, 0, 7.6);
      this.camera.lookAt(0, 0, 0);
    }

    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.clearTextGroup();
    this.textureCache.forEach((tex) => tex.dispose());
    this.textureCache.clear();
    this.renderer.dispose();
  }
}
