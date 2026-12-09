import { AudioAnalysisFrame, CustomizationSettings } from '../types';

const FFT_SIZE = 256; // 128 frequency bins

// Precomputed Hann window
const hannWindow = new Float32Array(FFT_SIZE);
for (let i = 0; i < FFT_SIZE; i++) {
  hannWindow[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (FFT_SIZE - 1)));
}

// Fast in-place Radix-2 Cooley-Tukey FFT
function fftMagnitude(real: Float32Array, imag: Float32Array): Uint8Array {
  const n = real.length;
  let j = 0;
  for (let i = 0; i < n; i++) {
    if (i < j) {
      [real[i], real[j]] = [real[j], real[i]];
      [imag[i], imag[j]] = [imag[j], imag[i]];
    }
    let m = n >> 1;
    while (m >= 1 && j >= m) {
      j -= m;
      m >>= 1;
    }
    j += m;
  }

  for (let len = 2; len <= n; len <<= 1) {
    const half = len >> 1;
    const angle = (-2 * Math.PI) / len;
    const wCos = Math.cos(angle);
    const wSin = Math.sin(angle);
    for (let i = 0; i < n; i += len) {
      let curCos = 1;
      let curSin = 0;
      for (let k = 0; k < half; k++) {
        const evenIdx = i + k;
        const oddIdx = evenIdx + half;
        const tReal = curCos * real[oddIdx] - curSin * imag[oddIdx];
        const tImag = curCos * imag[oddIdx] + curSin * real[oddIdx];
        real[oddIdx] = real[evenIdx] - tReal;
        imag[oddIdx] = imag[evenIdx] - tImag;
        real[evenIdx] += tReal;
        imag[evenIdx] += tImag;
        const nextCos = curCos * wCos - curSin * wSin;
        curSin = curCos * wSin + curSin * wCos;
        curCos = nextCos;
      }
    }
  }

  const bins = new Uint8Array(n / 2);
  for (let i = 0; i < n / 2; i++) {
    const mag = Math.sqrt(real[i] * real[i] + imag[i] * imag[i]) / (n / 4);
    const db = 20 * Math.log10(Math.max(1e-5, mag));
    const norm = Math.max(0, Math.min(1, (db + 72) / 68));
    bins[i] = Math.round(norm * 255);
  }
  return bins;
}

function createReverbImpulse(ctx: BaseAudioContext, seconds = 2.4, decay = 2.6): AudioBuffer {
  const rate = ctx.sampleRate;
  const length = Math.floor(rate * seconds);
  const impulse = ctx.createBuffer(2, length, rate);
  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, decay);
    }
  }
  return impulse;
}

function encodeWavBlob(buffer: AudioBuffer): Blob {
  const numCh = buffer.numberOfChannels;
  const sr = buffer.sampleRate;
  const len = buffer.length * numCh * 2;
  const arrayBuf = new ArrayBuffer(44 + len);
  const view = new DataView(arrayBuf);

  const writeStr = (off: number, str: string) => {
    for (let i = 0; i < str.length; i++) view.setUint8(off + i, str.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + len, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numCh, true);
  view.setUint32(24, sr, true);
  view.setUint32(28, sr * numCh * 2, true);
  view.setUint16(32, numCh * 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, len, true);

  let offset = 44;
  const channels = [];
  for (let c = 0; c < numCh; c++) channels.push(buffer.getChannelData(c));
  for (let i = 0; i < buffer.length; i++) {
    for (let c = 0; c < numCh; c++) {
      const s = Math.max(-1, Math.min(1, channels[c][i]));
      view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      offset += 2;
    }
  }
  return new Blob([arrayBuf], { type: 'audio/wav' });
}

export class LocalAudioAnalyzer {
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private leftAnalyser: AnalyserNode | null = null;
  private rightAnalyser: AnalyserNode | null = null;
  private sourceNode: MediaElementAudioSourceNode | null = null;
  private connectedEl: HTMLAudioElement | null = null;

  // Real-time FX Nodes
  private bassFilter: BiquadFilterNode | null = null;
  private lowPassFilter: BiquadFilterNode | null = null;
  private pannerNode: StereoPannerNode | null = null;
  private dryGain: GainNode | null = null;
  private wetGain: GainNode | null = null;
  private panLfo: OscillatorNode | null = null;
  private panLfoGain: GainNode | null = null;

  private freqBins = new Uint8Array(128);
  private timeData = new Float32Array(256);
  private leftTime = new Float32Array(256);
  private rightTime = new Float32Array(256);

  private decodedBuffer: AudioBuffer | null = null;
  private waveformPeaks: number[] = [];

  attachAudioElement(audioEl: HTMLAudioElement) {
    if (this.connectedEl === audioEl) return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }

    this.sourceNode = this.ctx.createMediaElementSource(audioEl);

    this.bassFilter = this.ctx.createBiquadFilter();
    this.bassFilter.type = 'lowshelf';
    this.bassFilter.frequency.value = 90;
    this.bassFilter.gain.value = 0;

    this.lowPassFilter = this.ctx.createBiquadFilter();
    this.lowPassFilter.type = 'lowpass';
    this.lowPassFilter.frequency.value = 20000;

    this.pannerNode = this.ctx.createStereoPanner();
    this.pannerNode.pan.value = 0;

    // LFO for 8D / 3D auto-panning
    this.panLfo = this.ctx.createOscillator();
    this.panLfo.type = 'sine';
    this.panLfo.frequency.value = 0.2;
    this.panLfoGain = this.ctx.createGain();
    this.panLfoGain.gain.value = 0;
    this.panLfo.connect(this.panLfoGain);
    this.panLfoGain.connect(this.pannerNode.pan);
    this.panLfo.start();

    // Reverb Convolver + Wet/Dry mix
    const convolver = this.ctx.createConvolver();
    convolver.buffer = createReverbImpulse(this.ctx, 2.4, 2.6);
    this.dryGain = this.ctx.createGain();
    this.dryGain.gain.value = 1;
    this.wetGain = this.ctx.createGain();
    this.wetGain.gain.value = 0;

    const fxOut = this.ctx.createGain();

    this.sourceNode.connect(this.bassFilter);
    this.bassFilter.connect(this.lowPassFilter);
    this.lowPassFilter.connect(this.pannerNode);

    this.pannerNode.connect(this.dryGain);
    this.dryGain.connect(fxOut);

    this.pannerNode.connect(convolver);
    convolver.connect(this.wetGain);
    this.wetGain.connect(fxOut);

    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 256;
    this.analyser.smoothingTimeConstant = 0.78;

    this.leftAnalyser = this.ctx.createAnalyser();
    this.leftAnalyser.fftSize = 256;
    this.rightAnalyser = this.ctx.createAnalyser();
    this.rightAnalyser.fftSize = 256;

    const splitter = this.ctx.createChannelSplitter(2);
    fxOut.connect(this.analyser);
    fxOut.connect(splitter);
    splitter.connect(this.leftAnalyser, 0);
    splitter.connect(this.rightAnalyser, 1);

    this.analyser.connect(this.ctx.destination);
    this.connectedEl = audioEl;
  }

  applyAudioFx(audioEl: HTMLAudioElement | null, settings: CustomizationSettings) {
    if (audioEl) {
      const speed = Math.max(0.65, Math.min(1.4, settings.audioSpeed || 1.0));
      if (Math.abs(audioEl.playbackRate - speed) > 0.01) {
        audioEl.playbackRate = speed;
      }
      if ('preservesPitch' in audioEl) {
        (audioEl as HTMLAudioElement & { preservesPitch: boolean }).preservesPitch = false;
      }
    }
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.bassFilter) this.bassFilter.gain.setTargetAtTime(settings.audioBassBoost || 0, now, 0.05);
    if (this.lowPassFilter) this.lowPassFilter.frequency.setTargetAtTime(settings.audioLowPass || 20000, now, 0.05);
    if (this.dryGain && this.wetGain) {
      const wet = Math.max(0, Math.min(1, settings.audioReverb || 0));
      this.wetGain.gain.setTargetAtTime(wet * 0.85, now, 0.05);
      this.dryGain.gain.setTargetAtTime(1 - wet * 0.35, now, 0.05);
    }
    if (this.panLfo && this.panLfoGain) {
      const panSpd = settings.audioPanSpeed || 0;
      if (panSpd > 0.01) {
        this.panLfo.frequency.setTargetAtTime(panSpd, now, 0.05);
        this.panLfoGain.gain.setTargetAtTime(settings.audioEffect === '3d-audio' ? 0.72 : 0.95, now, 0.05);
      } else {
        this.panLfoGain.gain.setTargetAtTime(0, now, 0.05);
      }
    }
  }

  hasActiveAudioFx(settings: CustomizationSettings): boolean {
    return (
      (settings.audioEffect && settings.audioEffect !== 'none') ||
      Math.abs((settings.audioSpeed || 1) - 1) > 0.01 ||
      (settings.audioBassBoost || 0) > 0.1 ||
      (settings.audioReverb || 0) > 0.01 ||
      (settings.audioPanSpeed || 0) > 0.01 ||
      (settings.audioLowPass || 20000) < 19500
    );
  }

  async renderProcessedWavBlob(settings: CustomizationSettings): Promise<Blob | null> {
    if (!this.decodedBuffer) return null;
    const speed = Math.max(0.65, Math.min(1.4, settings.audioSpeed || 1.0));
    const sr = this.decodedBuffer.sampleRate;
    const outLength = Math.ceil(this.decodedBuffer.length / speed);
    const offCtx = new OfflineAudioContext(2, outLength, sr);

    const src = offCtx.createBufferSource();
    src.buffer = this.decodedBuffer;
    src.playbackRate.value = speed;

    const bass = offCtx.createBiquadFilter();
    bass.type = 'lowshelf';
    bass.frequency.value = 90;
    bass.gain.value = settings.audioBassBoost || 0;

    const lp = offCtx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = settings.audioLowPass || 20000;

    const panner = offCtx.createStereoPanner();
    const panSpd = settings.audioPanSpeed || 0;
    if (panSpd > 0.01) {
      const lfo = offCtx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = panSpd;
      const lfoGain = offCtx.createGain();
      lfoGain.gain.value = settings.audioEffect === '3d-audio' ? 0.72 : 0.95;
      lfo.connect(lfoGain);
      lfoGain.connect(panner.pan);
      lfo.start(0);
    }

    const convolver = offCtx.createConvolver();
    convolver.buffer = createReverbImpulse(offCtx, 2.4, 2.6);
    const wet = Math.max(0, Math.min(1, settings.audioReverb || 0));
    const dryGain = offCtx.createGain();
    dryGain.gain.value = 1 - wet * 0.35;
    const wetGain = offCtx.createGain();
    wetGain.gain.value = wet * 0.85;

    src.connect(bass);
    bass.connect(lp);
    lp.connect(panner);
    panner.connect(dryGain);
    dryGain.connect(offCtx.destination);
    panner.connect(convolver);
    convolver.connect(wetGain);
    wetGain.connect(offCtx.destination);

    src.start(0);
    const rendered = await offCtx.startRendering();
    return encodeWavBlob(rendered);
  }

  async resumeContext() {
    if (this.ctx && this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }
  }

  async decodeAudioUrl(url: string): Promise<{ duration: number; peaks: number[] }> {
    const resp = await fetch(url);
    const arrBuf = await resp.arrayBuffer();
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const tempCtx = this.ctx || new AudioCtx();
    if (!this.ctx) this.ctx = tempCtx;

    const audioBuffer = await tempCtx.decodeAudioData(arrBuf);
    this.decodedBuffer = audioBuffer;
    this.waveformPeaks = this.computePeaks(audioBuffer, 600);
    return {
      duration: audioBuffer.duration,
      peaks: this.waveformPeaks,
    };
  }

  getPeaks(): number[] {
    return this.waveformPeaks;
  }

  private computePeaks(buffer: AudioBuffer, targetCount: number): number[] {
    const ch = buffer.getChannelData(0);
    const step = Math.max(1, Math.floor(ch.length / targetCount));
    const peaks: number[] = [];
    for (let i = 0; i < targetCount; i++) {
      const start = i * step;
      let max = 0;
      for (let j = 0; j < step && start + j < ch.length; j += 4) {
        const v = Math.abs(ch[start + j]);
        if (v > max) max = v;
      }
      peaks.push(max);
    }
    return peaks;
  }

  // Real-time frame from Web Audio API AnalyserNode
  getLiveFrame(reactivity = 1.0): AudioAnalysisFrame {
    if (!this.analyser) {
      return this.getIdleFrame();
    }
    this.analyser.getByteFrequencyData(this.freqBins);
    this.analyser.getFloatTimeDomainData(this.timeData);

    let leftLevel = 0;
    let rightLevel = 0;
    if (this.leftAnalyser && this.rightAnalyser) {
      this.leftAnalyser.getFloatTimeDomainData(this.leftTime);
      this.rightAnalyser.getFloatTimeDomainData(this.rightTime);
      let lSq = 0;
      let rSq = 0;
      for (let i = 0; i < this.leftTime.length; i++) {
        lSq += this.leftTime[i] * this.leftTime[i];
        rSq += this.rightTime[i] * this.rightTime[i];
      }
      leftLevel = Math.min(1, Math.sqrt(lSq / this.leftTime.length) * 3.0 * reactivity);
      rightLevel = Math.min(1, Math.sqrt(rSq / this.rightTime.length) * 3.0 * reactivity);
    }

    return this.buildFrameMetrics(this.freqBins, this.timeData, reactivity, leftLevel, rightLevel);
  }

  // Deterministic frame from decoded AudioBuffer at exact timestamp t (for offline MP4 export)
  getDeterministicFrame(timeSec: number, reactivity = 1.0): AudioAnalysisFrame {
    if (!this.decodedBuffer) {
      return this.getIdleFrame(timeSec);
    }
    const sr = this.decodedBuffer.sampleRate;
    const ch0 = this.decodedBuffer.getChannelData(0);
    const ch1 = this.decodedBuffer.numberOfChannels > 1 ? this.decodedBuffer.getChannelData(1) : ch0;

    const centerSample = Math.floor(timeSec * sr);
    const startSample = Math.max(0, centerSample - FFT_SIZE / 2);

    const real = new Float32Array(FFT_SIZE);
    const imag = new Float32Array(FFT_SIZE);
    const waveform = new Float32Array(FFT_SIZE);

    let lSq = 0;
    let rSq = 0;
    for (let i = 0; i < FFT_SIZE; i++) {
      const idx = startSample + i;
      const l = idx < ch0.length ? ch0[idx] : 0;
      const r = idx < ch1.length ? ch1[idx] : 0;
      lSq += l * l;
      rSq += r * r;
      const sample = (l + r) * 0.5;
      waveform[i] = sample;
      real[i] = sample * hannWindow[i];
    }

    const leftLevel = Math.min(1, Math.sqrt(lSq / FFT_SIZE) * 3.0 * reactivity);
    const rightLevel = Math.min(1, Math.sqrt(rSq / FFT_SIZE) * 3.0 * reactivity);
    const bins = fftMagnitude(real, imag);
    return this.buildFrameMetrics(bins, waveform, reactivity, leftLevel, rightLevel);
  }

  private buildFrameMetrics(
    bins: Uint8Array,
    waveform: Float32Array,
    reactivity: number,
    leftLevel = 0.2,
    rightLevel = 0.2
  ): AudioAnalysisFrame {
    let bassSum = 0;
    for (let i = 0; i < 8; i++) bassSum += bins[i];
    let midSum = 0;
    for (let i = 8; i < 36; i++) midSum += bins[i];
    let trebleSum = 0;
    for (let i = 36; i < 96; i++) trebleSum += bins[i];

    let sq = 0;
    for (let i = 0; i < waveform.length; i++) sq += waveform[i] * waveform[i];
    const rms = Math.min(1, Math.sqrt(sq / waveform.length) * 2.2 * reactivity);
    const sumLR = leftLevel + rightLevel;
    const stereoPan = sumLR > 0.02 ? (rightLevel - leftLevel) / sumLR : 0;

    return {
      rms,
      bass: Math.min(1, (bassSum / (8 * 255)) * reactivity),
      mid: Math.min(1, (midSum / (28 * 255)) * reactivity),
      treble: Math.min(1, (trebleSum / (60 * 255)) * reactivity),
      leftLevel,
      rightLevel,
      stereoPan: Math.max(-1, Math.min(1, stereoPan * 1.45)),
      bins,
      waveform,
    };
  }

  private getIdleFrame(t = 0): AudioAnalysisFrame {
    const bins = new Uint8Array(128);
    const waveform = new Float32Array(256);
    for (let i = 0; i < 128; i++) {
      bins[i] = Math.round(18 + 14 * Math.sin(t * 2.5 + i * 0.15));
    }
    const pan = Math.sin(t * 1.4) * 0.65;
    return {
      rms: 0.08,
      bass: 0.1,
      mid: 0.08,
      treble: 0.06,
      leftLevel: Math.max(0.05, 0.25 - pan * 0.2),
      rightLevel: Math.max(0.05, 0.25 + pan * 0.2),
      stereoPan: pan,
      bins,
      waveform,
    };
  }
}

export const sharedAudioAnalyzer = new LocalAudioAnalyzer();
