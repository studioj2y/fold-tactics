import type { MoveType, UnitTypeId } from '../core/types';

export type SoundCueId =
  | 'ui_tap'
  | 'ui_cancel'
  | 'ui_stamp'
  | 'turn_start'
  | 'move_inf'
  | 'move_tread'
  | 'move_hover'
  | 'move_air'
  | 'fire_cannon'
  | 'fire_rocket'
  | 'fire_mg'
  | 'explode'
  | 'capture'
  | 'build'
  | 'victory'
  | 'paper_flap'
  | 'fog_peel'
  | 'power_cop'
  | 'power_scop'
  | 'power_tag'
  | 'boss_horn'
  | 'boss_bombard'
  | 'hit_impact';

export interface AudioParamLike {
  setValueAtTime(value: number, startTime: number): void;
  linearRampToValueAtTime(value: number, endTime: number): void;
  exponentialRampToValueAtTime(value: number, endTime: number): void;
}

export interface GainNodeLike {
  readonly gain: AudioParamLike;
  connect(dest: unknown): void;
}

export interface OscillatorNodeLike {
  type: OscillatorType;
  readonly frequency: AudioParamLike;
  connect(dest: unknown): void;
  start(when?: number): void;
  stop(when?: number): void;
}

export interface BiquadFilterNodeLike {
  type: BiquadFilterType;
  readonly frequency: AudioParamLike;
  readonly Q: AudioParamLike;
  connect(dest: unknown): void;
}

export interface BufferSourceNodeLike {
  buffer: AudioBuffer | null;
  connect(dest: unknown): void;
  start(when?: number): void;
  stop(when?: number): void;
}

export interface AudioBufferLike {
  getChannelData(channel: number): Float32Array;
}

export interface AudioContextLike {
  readonly state: AudioContextState;
  readonly currentTime: number;
  readonly sampleRate: number;
  readonly destination: unknown;
  resume(): Promise<void>;
  close?(): Promise<void>;
  createGain(): GainNodeLike;
  createOscillator(): OscillatorNodeLike;
  createBiquadFilter(): BiquadFilterNodeLike;
  createBuffer(numChannels: number, length: number, sampleRate: number): AudioBufferLike;
  createBufferSource(): BufferSourceNodeLike;
}

export type AudioContextFactory = () => AudioContextLike | null;

export function mapMoveTypeToCue(moveType: MoveType): SoundCueId {
  switch (moveType) {
    case 'INF':
    case 'EXO':
      return 'move_inf';
    case 'HOVER':
      return 'move_hover';
    case 'AIR':
      return 'move_air';
    default:
      return 'move_tread';
  }
}

export function mapAttackToCue(unitType: UnitTypeId, ammoBefore: number | null): SoundCueId {
  if (unitType === 'KAT') {
    return 'fire_rocket';
  }
  if (
    unitType === 'INF' ||
    unitType === 'SCT' ||
    unitType === 'FLK' ||
    unitType === 'GUN' ||
    (ammoBefore !== null && ammoBefore <= 0)
  ) {
    return 'fire_mg';
  }
  return 'fire_cannon';
}

interface BiquadCoeffs {
  b0: number;
  b1: number;
  b2: number;
  a1: number;
  a2: number;
  x1: number;
  x2: number;
  y1: number;
  y2: number;
}

function makeBiquad(kind: 'lowpass' | 'highpass' | 'bandpass', freq: number, q: number, sr: number): BiquadCoeffs {
  const w0 = (2 * Math.PI * Math.min(sr * 0.45, Math.max(20, freq))) / sr;
  const cos = Math.cos(w0);
  const sin = Math.sin(w0);
  const alpha = sin / (2 * Math.max(0.1, q));
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  const a0 = 1 + alpha;
  const a1 = (-2 * cos) / a0;
  const a2 = (1 - alpha) / a0;
  if (kind === 'lowpass') {
    b0 = (1 - cos) / 2 / a0;
    b1 = (1 - cos) / a0;
    b2 = b0;
  } else if (kind === 'highpass') {
    b0 = (1 + cos) / 2 / a0;
    b1 = -(1 + cos) / a0;
    b2 = b0;
  } else {
    b0 = alpha / a0;
    b1 = 0;
    b2 = -alpha / a0;
  }
  return { b0, b1, b2, a1, a2, x1: 0, x2: 0, y1: 0, y2: 0 };
}

function stepBiquad(c: BiquadCoeffs, x: number): number {
  const y = c.b0 * x + c.b1 * c.x1 + c.b2 * c.x2 - c.a1 * c.y1 - c.a2 * c.y2;
  c.x2 = c.x1;
  c.x1 = x;
  c.y2 = c.y1;
  c.y1 = y;
  return y;
}

function smoothstep01(a: number, b: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - a) / Math.max(1e-6, b - a)));
  return t * t * (3 - 2 * t);
}

/**
 * 纯函数确定性合成 1.5kHz 暖噪纸页翻折/弹起拟音（xikhar/papercraft FLAP_PRESETS.warm 配方）：
 * 脉冲纤维微裂粒子 + 重尾门控擦纸声床 + 级联 1500Hz 双二阶低通，确保 >= 80% 能量低于 1.6kHz 且零爆音。
 */
export function synthWarmPaperFlap(
  sampleRate = 48000,
  seed = 20261129,
  opts: { readonly size?: number; readonly up?: boolean } = {}
): Float32Array {
  const sr = Math.max(8000, sampleRate);
  const size = Math.max(0, Math.min(1, opts.size ?? 0.5));
  const up = opts.up ?? true;
  let a = (seed >>> 0) || 1;
  const rand = (): number => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const duration = (0.10 + Math.pow(size, 1.35) * 0.11) * (up ? 1.0 : 0.92);
  const len = Math.max(256, Math.floor(sr * (duration + 0.012)));
  const buf = new Float32Array(len);

  const brightness = (0.94 - size * 0.22) * (up ? 1 : 0.9);
  const pitch = 0.56 + rand() * 0.16;
  const fs = pitch * brightness;

  // 重尾门控噪声床 + 折痕纤维脉冲簇
  let gate = 0.35;
  const gateInterval = Math.max(1, Math.round(sr * 0.00035));
  const grainAmp = up ? 0.095 : 0.055;
  let grainEnv = 0;

  const bedBp = makeBiquad('bandpass', 1150 * fs, 0.55, sr);
  const bodyBp = makeBiquad('bandpass', 760 * fs, 1.4, sr);
  const thumpBp = makeBiquad('bandpass', 360 * fs, 1.3, sr);
  const lp1 = makeBiquad('lowpass', 1480, 0.65, sr);
  const lp2 = makeBiquad('lowpass', 1520, 0.65, sr);
  const hp = makeBiquad('highpass', 260, 0.7, sr);

  const durSamples = Math.floor(sr * duration);
  const thumpScale = size > 0.25 ? (up ? 0.42 : 0.18) : 0;

  for (let i = 0; i < len; i++) {
    const t = i / sr;
    const u = Math.min(1, i / Math.max(1, durSamples));
    const n1 = rand() * 2 - 1;
    const n2 = rand() * 2 - 1;

    if (i % gateInterval === 0) {
      const r = rand() * 2 - 1;
      const targetGate = 0.35 + 3.25 * Math.pow(r, 4);
      gate += (targetGate - gate) * 0.45;
    }

    // 稀疏纤维裂响脉冲（0.15~0.9ms 衰减）
    if (rand() < (u < 0.12 ? 0.09 : u < 0.65 ? 0.035 : 0.015)) {
      grainEnv = Math.min(1.0, grainEnv + (0.45 + rand() * 0.55));
    } else {
      grainEnv *= Math.exp(-1 / (sr * 0.00055));
    }

    const bedEnv = up
      ? Math.exp(-t / (duration * 0.42))
      : Math.min(1, t / 0.022) * Math.exp(-Math.max(0, t - 0.022) / (duration * 0.45));

    const bedSample = n1 * bedEnv * gate * 0.38;
    const grainSample = n2 * grainEnv * grainAmp * 3.2;
    const thumpSample = n1 * Math.exp(-t / 0.014) * thumpScale;

    let y =
      stepBiquad(bedBp, bedSample) * 0.65 +
      stepBiquad(bodyBp, grainSample) * 0.85 +
      grainSample * 0.35 +
      stepBiquad(thumpBp, thumpSample);

    y = stepBiquad(hp, y);
    y = stepBiquad(lp1, y);
    y = stepBiquad(lp2, y);

    const attackEnv = smoothstep01(0, 0.0038, t);
    const tailEnv = u > 0.78 ? 1 - smoothstep01(0.78, 1.0, u) : 1;
    const silentEnd = i >= len - Math.max(8, Math.floor(sr * 0.002)) ? 0 : 1;
    buf[i] = y * attackEnv * tailEnv * silentEnd;
  }

  let peak = 0;
  for (let i = 0; i < len; i++) {
    const aVal = Math.abs(buf[i]!);
    if (aVal > peak) peak = aVal;
  }
  if (peak > 1e-6) {
    const gain = 0.86 / peak;
    for (let i = 0; i < len; i++) {
      buf[i] = buf[i]! * gain;
    }
  }
  return buf;
}

function defaultAudioContextFactory(): AudioContextLike | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const win = window as unknown as {
    AudioContext?: new () => AudioContextLike;
    webkitAudioContext?: new () => AudioContextLike;
  };
  const Ctor = win.AudioContext ?? win.webkitAudioContext;
  if (!Ctor) {
    return null;
  }
  try {
    return new Ctor();
  } catch {
    return null;
  }
}

/**
 * 零外部音频资源依赖的程序化柴油机械 × 手账纸艺音效器。
 * 全链路自带安全异常隔离，在无音频设备或未解锁阶段保持零控制台错误。
 */
export class SoundBank {
  private ctx: AudioContextLike | null = null;
  private masterGain: GainNodeLike | null = null;
  private noiseBuffer: AudioBufferLike | null = null;
  private flapBuffers: AudioBufferLike[] = [];
  private flapCounter = 0;
  private lastFlapTime = -1;
  private muted = false;
  private volume = 0.80;
  private disposed = false;

  constructor(private readonly factory: AudioContextFactory = defaultAudioContextFactory) {}

  public isMuted(): boolean {
    return this.muted;
  }

  public getVolume(): number {
    return this.volume;
  }

  private getMasterGainValue(): number {
    return this.muted ? 0 : Math.max(0, Math.min(1, this.volume)) * 0.35;
  }

  public setVolume(volume: number): void {
    const clamped = Math.max(0, Math.min(1, Number.isFinite(volume) ? volume : 0.8));
    this.volume = clamped;
    if (this.ctx && this.masterGain) {
      try {
        this.masterGain.gain.setValueAtTime(this.getMasterGainValue(), this.ctx.currentTime);
      } catch {
        // 忽略无音频后端时的参数写入异常
      }
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.ctx && this.masterGain) {
      try {
        this.masterGain.gain.setValueAtTime(this.getMasterGainValue(), this.ctx.currentTime);
      } catch {
        // 忽略无音频后端时的参数写入异常
      }
    }
  }

  public unlock(): void {
    if (this.disposed) {
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx) {
      return;
    }
    if (ctx.state === 'suspended') {
      try {
        void ctx.resume().catch(() => {});
      } catch {
        // 忽略受限浏览器策略导致的恢复拒斥
      }
    }
  }

  public play(cue: SoundCueId): void {
    if (this.disposed || this.muted) {
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx) {
      return;
    }
    if (ctx.state === 'suspended') {
      try {
        void ctx.resume().catch(() => {});
      } catch {
        return;
      }
    }
    try {
      this.triggerCue(ctx, cue, ctx.currentTime);
    } catch {
      // 任何播放失败均静默降级，确保不影响游戏循环
    }
  }

  public dispose(): void {
    this.disposed = true;
    const ctx = this.ctx;
    this.ctx = null;
    this.masterGain = null;
    this.noiseBuffer = null;
    this.flapBuffers = [];
    if (ctx && typeof ctx.close === 'function') {
      try {
        void ctx.close().catch(() => {});
      } catch {
        // 忽略关闭异常
      }
    }
  }

  private ensureContext(): AudioContextLike | null {
    if (this.ctx) {
      return this.ctx;
    }
    const created = this.factory();
    if (!created) {
      return null;
    }
    try {
      const master = created.createGain();
      master.gain.setValueAtTime(this.getMasterGainValue(), created.currentTime);
      master.connect(created.destination);
      this.ctx = created;
      this.masterGain = master;
      return created;
    } catch {
      return null;
    }
  }

  private getNoiseBuffer(ctx: AudioContextLike): AudioBufferLike {
    if (this.noiseBuffer) {
      return this.noiseBuffer;
    }
    const length = Math.max(1024, Math.floor(ctx.sampleRate * 0.6));
    const buf = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buf.getChannelData(0);
    // 确定性 LCG 伪随机生成暖噪样本
    let seed = 0x51a7b3cd;
    for (let i = 0; i < length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      data[i] = (seed / 0xffffffff) * 2 - 1;
    }
    this.noiseBuffer = buf;
    return buf;
  }

  private getWarmFlapBuffer(ctx: AudioContextLike, idx: number): AudioBufferLike {
    if (this.flapBuffers[idx]) {
      return this.flapBuffers[idx]!;
    }
    const samples = synthWarmPaperFlap(ctx.sampleRate, 0x2468ace1 + idx * 7919, {
      size: 0.52 + (idx % 3) * 0.14,
      up: true
    });
    const buf = ctx.createBuffer(1, samples.length, ctx.sampleRate);
    buf.getChannelData(0).set(samples);
    this.flapBuffers[idx] = buf;
    return buf;
  }

  private playWarmFlap(ctx: AudioContextLike, now: number, gainLevel = 0.22, enforceSpacing = true): void {
    if (!this.masterGain) return;
    if (enforceSpacing && this.lastFlapTime >= 0 && now - this.lastFlapTime < 0.5) {
      return;
    }
    this.lastFlapTime = now;
    const idx = this.flapCounter++ % 4;
    const buf = this.getWarmFlapBuffer(ctx, idx);
    const src = ctx.createBufferSource();
    src.buffer = buf as unknown as AudioBuffer;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gainLevel, now);
    src.connect(g);
    g.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.28);
  }

  private scheduleTone(
    ctx: AudioContextLike,
    startTime: number,
    duration: number,
    type: OscillatorType,
    freqStart: number,
    freqEnd: number,
    gainPeak: number,
    filterHz?: number
  ): void {
    if (!this.masterGain) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freqStart), startTime);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), startTime + duration);
    }

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(gainPeak, startTime + Math.min(0.012, duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    if (filterHz) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(filterHz, startTime);
      filter.Q.setValueAtTime(1.1, startTime);
      osc.connect(filter);
      filter.connect(gain);
    } else {
      osc.connect(gain);
    }
    gain.connect(this.masterGain);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.01);
  }

  private scheduleNoise(
    ctx: AudioContextLike,
    startTime: number,
    duration: number,
    filterType: BiquadFilterType,
    filterHz: number,
    q: number,
    gainPeak: number
  ): void {
    if (!this.masterGain) return;
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx) as unknown as AudioBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(filterHz, startTime);
    filter.Q.setValueAtTime(q, startTime);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(gainPeak, startTime + Math.min(0.01, duration * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(startTime);
    src.stop(startTime + duration + 0.01);
  }

  private triggerCue(ctx: AudioContextLike, cue: SoundCueId, now: number): void {
    switch (cue) {
      case 'ui_tap':
        this.scheduleTone(ctx, now, 0.055, 'triangle', 520, 310, 0.24, 1500);
        this.scheduleNoise(ctx, now, 0.025, 'lowpass', 1450, 0.8, 0.08);
        break;
      case 'ui_cancel':
        this.scheduleTone(ctx, now, 0.075, 'triangle', 340, 210, 0.20, 1200);
        break;
      case 'ui_stamp':
        this.scheduleTone(ctx, now, 0.11, 'sine', 165, 58, 0.42);
        this.scheduleNoise(ctx, now, 0.045, 'lowpass', 950, 1.0, 0.22);
        break;
      case 'paper_flap':
        this.playWarmFlap(ctx, now, 0.24, true);
        break;
      case 'fog_peel':
        this.playWarmFlap(ctx, now, 0.18, false);
        break;
      case 'turn_start':
        this.scheduleTone(ctx, now, 0.12, 'triangle', 440, 440, 0.22);
        this.scheduleTone(ctx, now + 0.09, 0.19, 'triangle', 587, 587, 0.26);
        break;
      case 'move_inf':
        this.scheduleNoise(ctx, now, 0.045, 'bandpass', 720, 1.6, 0.18);
        this.scheduleNoise(ctx, now + 0.08, 0.045, 'bandpass', 660, 1.6, 0.16);
        break;
      case 'move_tread':
        this.scheduleTone(ctx, now, 0.24, 'sawtooth', 92, 68, 0.22, 340);
        this.scheduleNoise(ctx, now, 0.22, 'lowpass', 480, 1.2, 0.14);
        break;
      case 'move_hover':
        this.scheduleNoise(ctx, now, 0.22, 'bandpass', 960, 2.8, 0.22);
        this.scheduleTone(ctx, now, 0.22, 'sine', 210, 290, 0.12);
        break;
      case 'move_air':
        for (let i = 0; i < 3; i++) {
          this.scheduleNoise(ctx, now + i * 0.065, 0.05, 'bandpass', 1100, 2.2, 0.18);
        }
        break;
      case 'fire_cannon':
        this.scheduleTone(ctx, now, 0.22, 'sawtooth', 190, 42, 0.44, 720);
        this.scheduleNoise(ctx, now, 0.18, 'bandpass', 620, 1.0, 0.34);
        break;
      case 'fire_rocket':
        this.scheduleTone(ctx, now, 0.26, 'sawtooth', 260, 740, 0.22, 1600);
        this.scheduleNoise(ctx, now, 0.26, 'bandpass', 1300, 1.6, 0.28);
        break;
      case 'fire_mg':
        for (let i = 0; i < 3; i++) {
          this.scheduleNoise(ctx, now + i * 0.048, 0.036, 'bandpass', 1500, 1.8, 0.24);
          this.scheduleTone(ctx, now + i * 0.048, 0.032, 'square', 280, 130, 0.12, 950);
        }
        break;
      case 'explode':
        this.scheduleTone(ctx, now, 0.34, 'sine', 135, 34, 0.48);
        this.scheduleNoise(ctx, now + 0.02, 0.32, 'bandpass', 920, 0.9, 0.36);
        break;
      case 'capture':
        this.scheduleTone(ctx, now, 0.10, 'triangle', 523, 523, 0.24);
        this.scheduleTone(ctx, now + 0.085, 0.16, 'triangle', 659, 659, 0.28);
        break;
      case 'build':
        this.scheduleTone(ctx, now, 0.07, 'square', 210, 140, 0.18, 820);
        this.scheduleNoise(ctx, now + 0.04, 0.08, 'bandpass', 1200, 2.4, 0.16);
        this.scheduleTone(ctx, now + 0.10, 0.11, 'triangle', 392, 523, 0.22);
        break;
      case 'power_cop':
        this.playWarmFlap(ctx, now, 0.20, false);
        this.scheduleTone(ctx, now + 0.03, 0.14, 'sawtooth', 392, 392, 0.22, 1300);
        this.scheduleTone(ctx, now + 0.13, 0.24, 'triangle', 523, 523, 0.28);
        break;
      case 'power_scop':
        this.playWarmFlap(ctx, now, 0.22, false);
        this.scheduleTone(ctx, now + 0.02, 0.11, 'sawtooth', 392, 392, 0.22, 1400);
        this.scheduleTone(ctx, now + 0.11, 0.11, 'sawtooth', 523, 523, 0.24, 1500);
        this.scheduleTone(ctx, now + 0.20, 0.28, 'triangle', 659, 784, 0.30);
        break;
      case 'power_tag':
        this.playWarmFlap(ctx, now, 0.25, false);
        this.scheduleTone(ctx, now + 0.02, 0.12, 'sawtooth', 392, 392, 0.24, 1450);
        this.scheduleTone(ctx, now + 0.10, 0.12, 'sawtooth', 494, 494, 0.24, 1500);
        this.scheduleTone(ctx, now + 0.18, 0.14, 'triangle', 659, 659, 0.26);
        this.scheduleTone(ctx, now + 0.28, 0.34, 'triangle', 784, 1046, 0.32);
        break;
      case 'boss_horn':
        this.scheduleTone(ctx, now, 0.42, 'sawtooth', 110, 104, 0.28, 880);
        this.scheduleTone(ctx, now + 0.02, 0.40, 'sawtooth', 138, 131, 0.24, 920);
        this.scheduleTone(ctx, now + 0.16, 0.38, 'triangle', 164, 156, 0.20);
        this.scheduleNoise(ctx, now, 0.36, 'lowpass', 460, 0.9, 0.14);
        break;
      case 'boss_bombard':
        this.scheduleTone(ctx, now, 0.24, 'triangle', 140, 46, 0.38);
        this.scheduleTone(ctx, now + 0.03, 0.18, 'sawtooth', 260, 84, 0.24, 950);
        this.scheduleNoise(ctx, now + 0.02, 0.34, 'lowpass', 1180, 0.8, 0.36);
        break;
      case 'hit_impact':
        this.scheduleTone(ctx, now, 0.11, 'triangle', 215, 56, 0.40);
        this.scheduleTone(ctx, now + 0.01, 0.065, 'square', 360, 118, 0.16, 1250);
        this.scheduleNoise(ctx, now, 0.07, 'bandpass', 1080, 1.3, 0.28);
        break;
      case 'victory':
        this.scheduleTone(ctx, now, 0.14, 'triangle', 523, 523, 0.24);
        this.scheduleTone(ctx, now + 0.11, 0.14, 'triangle', 659, 659, 0.24);
        this.scheduleTone(ctx, now + 0.22, 0.28, 'triangle', 784, 784, 0.30);
        break;
    }
  }
}
