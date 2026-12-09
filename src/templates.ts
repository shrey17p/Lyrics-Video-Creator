import { AspectRatio, CustomizationSettings, ResolutionPreset, VideoTemplate } from './types';

export const DEFAULT_SETTINGS: CustomizationSettings = {
  fontFamily: 'Inter, system-ui, sans-serif',
  fontSize: 54,
  fontWeight: '800',
  textPositionX: 0,
  textPositionY: 0,
  textAlign: 'left',
  textColor: '#ffffff',
  secondaryColor: '#ec4899',
  useGradient: false,
  gradientAngle: 135,
  letterSpacing: 1,
  textShadowBlur: 18,
  textShadowColor: 'rgba(0,0,0,0.75)',
  glowIntensity: 0,
  glowColor: '#ec4899',
  outlineWidth: 0,
  outlineColor: '#000000',

  backgroundType: 'image',
  backgroundColor: '#09090b',
  backgroundGradientStart: '#3b1d2e',
  backgroundGradientEnd: '#141118',
  backgroundBlur: 24,
  backgroundDim: 0.45,
  backgroundOverlayColor: '#000000',
  songTitle: 'MIDNIGHT HORIZON',
  artistName: 'SONICLYRIC',
  albumLabel: 'VOL 001',
  releaseDate: '2026',

  animationSpeed: 1.0,
  animationDuration: 0.45,
  transitionEffect: 'fade',

  depth3D: 0.75,
  rotation3DX: 0,
  rotation3DY: 0,
  rotation3DZ: 0,
  spatialMovementDir: 'alternating',
  spatialCameraAngle: 0,
  spatialWordsPerChunk: 3,

  coverStyle: 'sleeve-vinyl-right',
  coverTitleGap: 44,
  showCoverCard: true,
  visualizerEnabled: true,
  visualizerStyle: 'bars',
  visualizerVariant: 'layered-wave',
  visualizerPlacement: 'under-cover',
  visualizerX: 0,
  visualizerY: 0,
  visualizerScale: 1.0,
  visualizerColor: '#ffffff',
  visualizerReactivity: 1.2,
  visualizerBarCount: 40,

  showChannelBadge: false,
  channelName: 'MyTunes',
  channelHandle: '@mytunes',
  showSubscribeLike: false,
  youtubeCorner: 'top-left',
  subscribeCorner: 'top-right',

  audioEffect: 'none',
  audioSpeed: 1.0,
  audioBassBoost: 0,
  audioReverb: 0,
  audioPanSpeed: 0,
  audioLowPass: 20000,

  vignette: 0.35,
  filmGrain: 0.1,
  audioReactiveBg: true,
};

export const AUDIO_FX_PRESETS: Record<
  CustomizationSettings['audioEffect'],
  {
    label: string;
    audioSpeed: number;
    audioBassBoost: number;
    audioReverb: number;
    audioPanSpeed: number;
    audioLowPass: number;
  }
> = {
  none: { label: 'Original (No FX)', audioSpeed: 1.0, audioBassBoost: 0, audioReverb: 0, audioPanSpeed: 0, audioLowPass: 20000 },
  '8d-audio': { label: '8D Audio (360° Auto-Pan + Hall)', audioSpeed: 1.0, audioBassBoost: 3, audioReverb: 0.42, audioPanSpeed: 0.22, audioLowPass: 18000 },
  '3d-audio': { label: '3D Spatial Audio (Wide + Room)', audioSpeed: 1.0, audioBassBoost: 2, audioReverb: 0.28, audioPanSpeed: 0.12, audioLowPass: 19000 },
  'bass-boost': { label: 'Bass Boost (+10dB Sub)', audioSpeed: 1.0, audioBassBoost: 10, audioReverb: 0.08, audioPanSpeed: 0, audioLowPass: 20000 },
  nightcore: { label: 'Nightcore (Fast + High Pitch)', audioSpeed: 1.22, audioBassBoost: 2, audioReverb: 0.1, audioPanSpeed: 0, audioLowPass: 20000 },
  lofi: { label: 'Lo-Fi Chill (Warm + Slow)', audioSpeed: 0.9, audioBassBoost: 4, audioReverb: 0.25, audioPanSpeed: 0, audioLowPass: 2600 },
  'slowed-reverb': { label: 'Slowed + Reverb', audioSpeed: 0.84, audioBassBoost: 3, audioReverb: 0.6, audioPanSpeed: 0, audioLowPass: 14000 },
  reverb: { label: 'Concert Hall Reverb', audioSpeed: 1.0, audioBassBoost: 0, audioReverb: 0.58, audioPanSpeed: 0, audioLowPass: 18500 },
};

export const FONT_OPTIONS = [
  { label: 'Inter (Modern Sans)', value: 'Inter, system-ui, sans-serif' },
  { label: 'Caveat (Chill Handwritten)', value: '"Caveat", "Segoe Script", cursive' },
  { label: 'Indie Flower (Lo-Fi Marker)', value: '"Indie Flower", "Segoe Script", cursive' },
  { label: 'Shadows Into Light (Soft Script)', value: '"Shadows Into Light", "Segoe Script", cursive' },
  { label: 'Pacifico (Smooth Brush)', value: '"Pacifico", "Brush Script MT", cursive' },
  { label: 'Permanent Marker (Street Brush)', value: '"Permanent Marker", Impact, cursive' },
  { label: 'Amatic SC (Tall Indie)', value: '"Amatic SC", Impact, sans-serif' },
  { label: 'Space Grotesk (Futuristic)', value: '"Space Grotesk", Inter, sans-serif' },
  { label: 'Syne (Editorial Art)', value: '"Syne", Inter, sans-serif' },
  { label: 'Bebas Neue (Bold Poster)', value: '"Bebas Neue", Impact, sans-serif' },
  { label: 'Montserrat (Clean Geometric)', value: '"Montserrat", Inter, sans-serif' },
  { label: 'Playfair Display (Luxury Serif)', value: '"Playfair Display", Georgia, serif' },
  { label: 'JetBrains Mono (Lo-Fi Typewriter)', value: '"JetBrains Mono", "Courier New", monospace' },
  { label: 'Impact (Bold Condensed)', value: 'Impact, "Arial Narrow", sans-serif' },
];

export const VIDEO_TEMPLATES: VideoTemplate[] = [
  {
    id: 'apple-scroll',
    name: 'Streaming Scrolling Lyrics',
    category: 'Featured Showcase',
    engine: '2d',
    badge: 'STREAMING',
    accentColor: '#ec4899',
    description: 'Blurred backdrop, rotating vinyl/cover on the left, and smooth scrolling lyrics on the right.',
  },
  {
    id: 'lofi-chill-card',
    name: 'Lo-Fi Chill Scene',
    category: 'Featured Showcase',
    engine: '2d',
    badge: 'LO-FI',
    accentColor: '#38bdf8',
    description: 'Full background scene, bottom-left cover & title, bottom-right timecode & wave, centered lyrics.',
  },
  {
    id: 'colorful-brush-stack',
    name: 'Colorful Brush Stack',
    category: '2D Animated Lyrics',
    engine: '2d',
    badge: 'SCRIPT',
    accentColor: '#f43f5e',
    description: 'Vibrant pink, cyan & white stacked brush typography with staggered word-group reveals & stardust.',
  },
  {
    id: 'handwritten-doodle',
    name: 'Handwritten Script & Doodles',
    category: 'Featured Showcase',
    engine: '2d',
    badge: 'DOODLE',
    accentColor: '#fbbf24',
    description: 'Warm handwritten script lyrics over blurred background with animated hand-drawn doodle accents.',
  },
  {
    id: 'liquid-pink-paint',
    name: 'Liquid Paint Typography',
    category: '2D Animated Lyrics',
    engine: '2d',
    badge: 'LIQUID',
    accentColor: '#ec4899',
    description: 'Bold liquid-morphing typography with animated paint splashes, drips & fluid wave motion.',
  },
  {
    id: 'zoom-pan-kinetic',
    name: 'Dynamic Image Zoom & Pan',
    category: 'Image-Based Videos',
    engine: '2d',
    badge: 'ZOOM PAN',
    accentColor: '#22c55e',
    description: 'Camera zooms & pans to different parts of your background image on each lyric line.',
  },
  {
    id: 'starry-block-lyrics',
    name: 'Starry Night Stacked Block',
    category: '2D Animated Lyrics',
    engine: '2d',
    badge: 'STARS',
    accentColor: '#ef4444',
    description: 'Twinkling starfield backdrop with centered stacked two-tone lyrics & smooth pop-in.',
  },
  {
    id: 'center-disc-ring',
    name: 'Center Disc + Ring Viz + Particles',
    category: 'Simple Visualizers',
    engine: '2d',
    badge: 'RING + VIZ',
    accentColor: '#a855f7',
    description: 'Centered circular cover or rotating disc with 360° ring visualizer around it and floating particles.',
  },
  {
    id: 'floating-word-lyrics',
    name: 'Word-by-Word Floating Motion',
    category: '2D Animated Lyrics',
    engine: '2d',
    badge: 'FLOAT',
    accentColor: '#f8fafc',
    description: 'Clean typography revealing word-by-word with gentle continuous floating motion.',
  },
];

export function getResolutionDimensions(
  aspectRatio: AspectRatio,
  resolution: ResolutionPreset
): { width: number; height: number } {
  const base =
    resolution === '4k'
      ? { landscape: [3840, 2160], portrait: [2160, 3840], square: [2160, 2160] }
      : resolution === '1080p'
      ? { landscape: [1920, 1080], portrait: [1080, 1920], square: [1080, 1080] }
      : { landscape: [1280, 720], portrait: [720, 1280], square: [720, 720] };

  if (aspectRatio === '9:16') return { width: base.portrait[0], height: base.portrait[1] };
  if (aspectRatio === '1:1') return { width: base.square[0], height: base.square[1] };
  return { width: base.landscape[0], height: base.landscape[1] };
}
