export type AspectRatio = '16:9' | '9:16' | '1:1';
export type ResolutionPreset = '720p' | '1080p' | '4k';

export interface WordTiming {
  id: string;
  text: string;
  startTime: number;
  endTime: number;
}

export interface LyricLine {
  id: string;
  text: string;
  startTime: number;
  endTime: number;
  words?: WordTiming[];
}

export interface MediaAsset {
  id: string;
  name: string;
  filename: string;
  url: string;
  size?: number;
  mimetype?: string;
}

export interface TimelineItem {
  id: string;
  track: 'images' | 'backgrounds' | 'animations' | 'effects';
  label: string;
  startTime: number;
  endTime: number;
  assetUrl?: string;
  effectType?: 'vignette' | 'particles' | 'glitch' | 'bloom' | 'shake' | 'grain' | 'zoom' | 'parallax';
  color?: string;
  intensity?: number;
}

export interface CustomizationSettings {
  // Typography
  fontFamily: string;
  fontSize: number;
  fontWeight: string;
  textPositionX: number; // -100 to 100 (% offset from center)
  textPositionY: number; // -100 to 100 (% offset from center)
  textAlign: 'left' | 'center' | 'right';
  textColor: string;
  secondaryColor: string;
  useGradient: boolean;
  gradientAngle: number;
  letterSpacing: number;
  textShadowBlur: number;
  textShadowColor: string;
  glowIntensity: number;
  glowColor: string;
  outlineWidth: number;
  outlineColor: string;

  // Background & Song Metadata
  backgroundType: 'solid' | 'gradient' | 'image' | 'video-mesh';
  backgroundColor: string;
  backgroundGradientStart: string;
  backgroundGradientEnd: string;
  backgroundBlur: number;
  backgroundDim: number;
  backgroundOverlayColor?: string;
  songTitle: string;
  artistName: string;
  albumLabel: string;
  releaseDate: string;

  // Animation & Transitions
  animationSpeed: number; // 0.2 to 3.0
  animationDuration: number; // seconds
  transitionEffect: 'fade' | 'slide-up' | 'zoom' | 'blur' | 'spin' | 'none';

  // 3D & Spatial Kinetic Settings
  depth3D: number; // extrusion depth 0.1 to 2.0
  rotation3DX: number; // degrees
  rotation3DY: number; // degrees
  rotation3DZ: number; // degrees
  spatialMovementDir: 'approach' | 'recede' | 'orbit' | 'alternating';
  spatialCameraAngle: number; // degrees -45 to 45
  spatialWordsPerChunk: number; // 2 to 4 words at a time

  // Visualizer & Cover Disc Style
  coverStyle: 'cover-only' | 'sleeve-vinyl-right' | 'turntable-disc' | 'cd-jewel' | 'floating-vinyl-glow';
  coverTitleGap: number; // 12 to 120 px
  showCoverCard: boolean;
  visualizerEnabled: boolean;
  visualizerStyle: 'waveform' | 'circular' | 'bars' | 'particles' | 'none';
  visualizerVariant: 'bars' | 'layered-wave' | 'mirrored-wave' | 'circular-ring' | 'spectrum-line' | 'dual-dots' | 'stereo-lcr';
  visualizerPlacement: 'under-cover' | 'bottom-full' | 'under-lyrics' | 'custom';
  visualizerX: number; // -100 to 100
  visualizerY: number; // -100 to 100
  visualizerScale: number; // 0.5 to 2.0
  visualizerColor: string;
  visualizerReactivity: number; // 0.2 to 3.0
  visualizerBarCount: number; // 24 to 128

  // YouTube Channel & Subscribe/Like Overlay
  showChannelBadge: boolean;
  channelName: string;
  channelHandle: string;
  showSubscribeLike: boolean;
  youtubeCorner: 'top-left' | 'top-right' | 'bottom-left';
  subscribeCorner?: 'same' | 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';

  // Audio Effects (8D, 3D, Bass Boost, Nightcore, Lo-Fi, Reverb)
  audioEffect: 'none' | '8d-audio' | '3d-audio' | 'bass-boost' | 'nightcore' | 'lofi' | 'slowed-reverb' | 'reverb';
  audioSpeed: number; // 0.7 to 1.35
  audioBassBoost: number; // 0 to 15 dB
  audioReverb: number; // 0 to 1
  audioPanSpeed: number; // 0 to 1.0 Hz (0 = off)
  audioLowPass: number; // 1500 to 20000 Hz

  // Global FX
  vignette: number; // 0 to 1
  filmGrain: number; // 0 to 1
  audioReactiveBg: boolean;
}

export type TemplateCategory =
  | 'Featured Showcase'
  | '3D Spatial & Animated'
  | 'Simple Visualizers'
  | 'Simple Lyrics'
  | '2D Animated Lyrics'
  | 'Image-Based Videos';

export interface VideoTemplate {
  id: string;
  name: string;
  category: TemplateCategory;
  engine: '2d' | '3d';
  description: string;
  badge?: string;
  accentColor: string;
  defaults?: Partial<CustomizationSettings>;
}

export interface ProjectData {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  templateId: string;
  aspectRatio: AspectRatio;
  resolution: ResolutionPreset;
  fps: 30 | 60;
  audio: MediaAsset | null;
  audioDuration: number;
  images: MediaAsset[];
  activeBackgroundImageId: string | null;
  albumCoverImageId: string | null;
  channelLogoImageId?: string | null;
  backgroundVideo?: MediaAsset | null;
  lyrics: LyricLine[];
  timelineItems: TimelineItem[];
  settings: CustomizationSettings;
}

export interface AudioAnalysisFrame {
  rms: number;
  bass: number;
  mid: number;
  treble: number;
  leftLevel: number;
  rightLevel: number;
  stereoPan: number; // -1 (Left) to 0 (Center) to +1 (Right)
  bins: Uint8Array;
  waveform: Float32Array;
}
