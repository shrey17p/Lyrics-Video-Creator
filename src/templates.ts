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

  vignette: 0.35,
  filmGrain: 0.1,
  audioReactiveBg: true,
};

export const FONT_OPTIONS = [
  { label: 'Inter (Modern Sans)', value: 'Inter, system-ui, sans-serif' },
  { label: 'Playfair Display (Serif)', value: '"Playfair Display", Georgia, serif' },
  { label: 'Impact (Bold Condensed)', value: 'Impact, "Arial Narrow", sans-serif' },
  { label: 'JetBrains Mono (Mono)', value: '"JetBrains Mono", "Courier New", monospace' },
  { label: 'Georgia (Classic Serif)', value: 'Georgia, "Times New Roman", serif' },
];

export const VIDEO_TEMPLATES: VideoTemplate[] = [
  {
    id: 'apple-scroll',
    name: 'Streaming Scrolling Lyrics',
    category: 'Featured Showcase',
    engine: '2d',
    badge: 'STREAMING',
    accentColor: '#ec4899',
    description:
      'Blurred album-art backdrop with large cover art & mini visualizer on the left, and smooth scrolling lyrics on the right.',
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
