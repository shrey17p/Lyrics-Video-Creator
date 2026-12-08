import { AudioAnalysisFrame } from '../types';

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

export class LocalAudioAnalyzer {
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private leftAnalyser: AnalyserNode | null = null;
  private rightAnalyser: AnalyserNode | null = null;
  private sourceNode: MediaElementAudioSourceNode | null = null;
  private connectedEl: HTMLAudioElement | null = null;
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
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 256;
    this.analyser.smoothingTimeConstant = 0.78;

    this.leftAnalyser = this.ctx.createAnalyser();
    this.leftAnalyser.fftSize = 256;
    this.rightAnalyser = this.ctx.createAnalyser();
    this.rightAnalyser.fftSize = 256;

    const splitter = this.ctx.createChannelSplitter(2);
    this.sourceNode = this.ctx.createMediaElementSource(audioEl);
    this.sourceNode.connect(this.analyser);
    this.sourceNode.connect(splitter);
    splitter.connect(this.leftAnalyser, 0);
    splitter.connect(this.rightAnalyser, 1);

    this.analyser.connect(this.ctx.destination);
    this.connectedEl = audioEl;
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
