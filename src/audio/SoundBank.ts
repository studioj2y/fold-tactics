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
  | 'fire_artillery'
  | 'fire_air'
  | 'fire_hover'
  | 'explode'
  | 'capture'
  | 'capture_tick'
  | 'build'
  | 'victory'
  | 'paper_flap'
  | 'fog_peel'
  | 'washi_tear'
  | 'confetti_burst'
  | 'damage_creak'
  | 'power_cop'
  | 'power_scop'
  | 'power_tag'
  | 'boss_horn'
  | 'boss_bombard'
  | 'hit_impact'
  | 'hit_heavy';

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
  readonly playbackRate?: AudioParamLike;
  connect(dest: unknown): void;
  start(when?: number, offset?: number, duration?: number): void;
  stop(when?: number): void;
}

export interface AudioBufferLike {
  getChannelData(channel: number): Float32Array;
  readonly duration?: number;
}

export interface AudioContextLike {
  readonly state: AudioContextState;
  readonly currentTime: number;
  readonly sampleRate: number;
  readonly destination: unknown;
  resume(): Promise<void>;
  close?(): Promise<void>;
  decodeAudioData?(audioData: ArrayBuffer): Promise<AudioBufferLike>;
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
  if (ammoBefore !== null && ammoBefore <= 0) {
    return 'fire_mg';
  }
  if (unitType === 'KAT') {
    return 'fire_rocket';
  }
  if (unitType === 'HOW') {
    return 'fire_artillery';
  }
  if (unitType === 'GUN') {
    return 'fire_air';
  }
  if (unitType === 'HOV') {
    return 'fire_hover';
  }
  if (unitType === 'INF' || unitType === 'SCT' || unitType === 'FLK') {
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

function makeSeededRand(seed: number): () => number {
  let a = (seed >>> 0) || 1;
  return (): number => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function normalizePeak(buf: Float32Array, targetPeak = 0.84): Float32Array {
  let peak = 0;
  for (let i = 0; i < buf.length; i++) {
    const v = Math.abs(buf[i]!);
    if (v > peak) peak = v;
  }
  if (peak > 1e-6) {
    const scale = targetPeak / peak;
    for (let i = 0; i < buf.length; i++) {
      buf[i] = buf[i]! * scale;
    }
  }
  return buf;
}

/**
 * 确定性合成和纸胶带撕贴拟音（R2 SoundBank v2）：
 * 干爽中高频纤维微裂簇 + 温和纸面摩擦体，杜绝刺耳高频毛刺。
 */
export function synthWashiTapeTear(sampleRate = 48000, seed = 0x71e3a109): Float32Array {
  const sr = Math.max(8000, sampleRate);
  const dur = 0.14;
  const len = Math.max(256, Math.floor(sr * dur));
  const buf = new Float32Array(len);
  const rand = makeSeededRand(seed);
  const bpMid = makeBiquad('bandpass', 1850, 1.35, sr);
  const bpBody = makeBiquad('bandpass', 920, 1.1, sr);
  const lp = makeBiquad('lowpass', 3600, 0.7, sr);
  let crack = 0;
  for (let i = 0; i < len; i++) {
    const t = i / sr;
    const u = i / len;
    const n = rand() * 2 - 1;
    if (rand() < (u < 0.7 ? 0.065 : 0.02)) {
      crack = Math.min(1, crack + 0.55 + rand() * 0.45);
    } else {
      crack *= Math.exp(-1 / (sr * 0.00042));
    }
    const env = smoothstep01(0, 0.012, t) * (1 - smoothstep01(0.72, 1.0, u));
    const raw = stepBiquad(bpMid, n * crack * 1.4) + stepBiquad(bpBody, n * 0.42);
    buf[i] = stepBiquad(lp, raw) * env;
  }
  return normalizePeak(buf, 0.80);
}

/**
 * 确定性合成木柄橡胶印章砸落桌面拟音（R2 SoundBank v2）：
 * 桌面低频空腔共振 + 干脆卡纸受压闷响。
 */
export function synthWoodenStampThump(sampleRate = 48000, seed = 0x57a90b11): Float32Array {
  const sr = Math.max(8000, sampleRate);
  const dur = 0.16;
  const len = Math.max(256, Math.floor(sr * dur));
  const buf = new Float32Array(len);
  const rand = makeSeededRand(seed);
  const woodBp = makeBiquad('bandpass', 240, 2.6, sr);
  const paperBp = makeBiquad('bandpass', 880, 1.2, sr);
  let phase = 0;
  for (let i = 0; i < len; i++) {
    const t = i / sr;
    const freq = 148 * Math.exp(-t * 12) + 64;
    phase += (2 * Math.PI * freq) / sr;
    const body = Math.sin(phase) * Math.exp(-t / 0.042);
    const n = rand() * 2 - 1;
    const impact = stepBiquad(woodBp, n * Math.exp(-t / 0.018)) * 1.6;
    const slap = stepBiquad(paperBp, n * Math.exp(-t / 0.011)) * 0.72;
    const attack = smoothstep01(0, 0.0025, t);
    const tail = 1 - smoothstep01(0.84, 1.0, i / len);
    buf[i] = (body * 0.72 + impact + slap) * attack * tail;
  }
  return normalizePeak(buf, 0.88);
}

/**
 * 确定性合成厚卡纸折页弹立清脆声（R2 SoundBank v2）：
 * 折痕弹性瞬态 + 弹簧余震纸面扑动。
 */
export function synthCardstockPopSnap(sampleRate = 48000, seed = 0x6a9e22f3): Float32Array {
  const sr = Math.max(8000, sampleRate);
  const dur = 0.13;
  const len = Math.max(256, Math.floor(sr * dur));
  const buf = new Float32Array(len);
  const rand = makeSeededRand(seed);
  const snapBp = makeBiquad('bandpass', 1320, 1.5, sr);
  const thumpLp = makeBiquad('lowpass', 520, 0.9, sr);
  for (let i = 0; i < len; i++) {
    const t = i / sr;
    const n = rand() * 2 - 1;
    const p1 = Math.exp(-t / 0.011);
    const p2 = t > 0.032 ? Math.exp(-(t - 0.032) / 0.018) * 0.55 : 0;
    const snap = stepBiquad(snapBp, n * (p1 + p2) * 1.3);
    const thump = stepBiquad(thumpLp, n * Math.exp(-t / 0.022)) * 0.9;
    const attack = smoothstep01(0, 0.002, t);
    const tail = 1 - smoothstep01(0.8, 1.0, i / len);
    buf[i] = (snap + thump) * attack * tail;
  }
  return normalizePeak(buf, 0.84);
}

/**
 * 确定性合成微缩发条履带/齿轮咔嗒行进拟音（R2 SoundBank v2）。
 */
export function synthClockworkTreadClick(sampleRate = 48000, seed = 0xc10c4077): Float32Array {
  const sr = Math.max(8000, sampleRate);
  const dur = 0.18;
  const len = Math.max(256, Math.floor(sr * dur));
  const buf = new Float32Array(len);
  const rand = makeSeededRand(seed);
  const tickBp = makeBiquad('bandpass', 1520, 2.4, sr);
  const rollLp = makeBiquad('lowpass', 420, 1.0, sr);
  const clickTimes = [0.006, 0.044, 0.084, 0.126];
  for (let i = 0; i < len; i++) {
    const t = i / sr;
    const n = rand() * 2 - 1;
    let pulse = 0;
    for (const ct of clickTimes) {
      if (t >= ct) {
        pulse += Math.exp(-(t - ct) / 0.0045);
      }
    }
    const tick = stepBiquad(tickBp, n * pulse * 1.45);
    const roll = stepBiquad(rollLp, n * 0.32 * smoothstep01(0, 0.015, t));
    const tail = 1 - smoothstep01(0.84, 1.0, i / len);
    buf[i] = (tick + roll) * tail;
  }
  return normalizePeak(buf, 0.80);
}

/**
 * 确定性合成剪纸碎屑爆散拟音（R2 SoundBank v2）：
 * 多粒子纸片扑散，叠加在击毁/炮击/胜利印章上。
 */
export function synthPaperConfettiBurst(sampleRate = 48000, seed = 0xc0ffee55): Float32Array {
  const sr = Math.max(8000, sampleRate);
  const dur = 0.24;
  const len = Math.max(256, Math.floor(sr * dur));
  const buf = new Float32Array(len);
  const rand = makeSeededRand(seed);
  const flutterBp = makeBiquad('bandpass', 1420, 0.9, sr);
  const popLp = makeBiquad('lowpass', 680, 0.8, sr);
  let flakeEnv = 0;
  for (let i = 0; i < len; i++) {
    const t = i / sr;
    const u = i / len;
    const n = rand() * 2 - 1;
    if (rand() < (u < 0.35 ? 0.095 : 0.032)) {
      flakeEnv = Math.min(1, flakeEnv + 0.5 + rand() * 0.5);
    } else {
      flakeEnv *= Math.exp(-1 / (sr * 0.0008));
    }
    const pop = stepBiquad(popLp, n * Math.exp(-t / 0.016)) * 1.15;
    const flakes = stepBiquad(flutterBp, n * flakeEnv) * (1 - u * 0.65);
    const attack = smoothstep01(0, 0.0025, t);
    const tail = 1 - smoothstep01(0.82, 1.0, u);
    buf[i] = (pop + flakes) * attack * tail;
  }
  return normalizePeak(buf, 0.84);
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

type FoleyAtlasSliceKey =
  | 'noise'
  | 'washi_tear'
  | 'wood_stamp'
  | 'cardstock_snap'
  | 'clockwork_click'
  | 'confetti_burst';

interface FoleyAtlasLayout {
  readonly buffer: AudioBufferLike;
  readonly slices: Readonly<Record<FoleyAtlasSliceKey, { readonly offsetSec: number; readonly durationSec: number }>>;
}

/**
 * SoundBank v2：物理建模纸艺拟音图集（Foley Atlas）+ ±6% 音高微随机 + 可选外部采样覆盖。
 * 所有基础拟音共享 1 块缓存音频缓冲，全链路自带安全异常隔离与零爆音淡变。
 */
export class SoundBank {
  private ctx: AudioContextLike | null = null;
  private masterGain: GainNodeLike | null = null;
  private foleyAtlas: FoleyAtlasLayout | null = null;
  private flapBuffers: AudioBufferLike[] = [];
  private sampleOverrides = new Map<SoundCueId, AudioBufferLike>();
  private flapCounter = 0;
  private lastFlapTime = -1;
  private pitchSeed = 0x13579bdf;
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

  /**
   * 确定性 ±6% 音高微随机倍率，防止连续点击/行进/开火产生听觉疲劳。
   */
  public nextPitchJitter(spread = 0.06): number {
    this.pitchSeed = (Math.imul(this.pitchSeed, 1664525) + 1013904223) >>> 0;
    const u = (this.pitchSeed / 0xffffffff) * 2 - 1;
    return 1 + u * Math.max(0, Math.min(0.15, spread));
  }

  /**
   * 允许外部注入已解码的实体录音采样（.ogg/.webm），命中时优先播放真实采样。
   */
  public registerSampleBuffer(cue: SoundCueId, buffer: AudioBufferLike): void {
    if (!this.disposed) {
      this.sampleOverrides.set(cue, buffer);
    }
  }

  public async preloadFoleySamples(
    urls: Readonly<Partial<Record<SoundCueId, string>>>,
    fetcher: typeof fetch | undefined = typeof fetch === 'function' ? fetch : undefined
  ): Promise<number> {
    if (this.disposed || !fetcher) {
      return 0;
    }
    const ctx = this.ensureContext();
    if (!ctx || typeof ctx.decodeAudioData !== 'function') {
      return 0;
    }
    let loaded = 0;
    for (const [cue, url] of Object.entries(urls) as [SoundCueId, string | undefined][]) {
      if (!url || this.disposed) continue;
      try {
        const res = await fetcher(url);
        if (!res.ok) continue;
        const arr = await res.arrayBuffer();
        const decoded = await ctx.decodeAudioData(arr);
        this.sampleOverrides.set(cue, decoded);
        loaded += 1;
      } catch {
        // 静默降级至内置物理建模纸艺拟音
      }
    }
    return loaded;
  }

  private applyMasterGainSmooth(): void {
    if (!this.ctx || !this.masterGain) {
      return;
    }
    try {
      const now = this.ctx.currentTime;
      const target = this.getMasterGainValue();
      this.masterGain.gain.setValueAtTime(target, now);
      this.masterGain.gain.linearRampToValueAtTime(target, now + 0.012);
    } catch {
      // 忽略无音频后端时的参数写入异常
    }
  }

  public setVolume(volume: number): void {
    const clamped = Math.max(0, Math.min(1, Number.isFinite(volume) ? volume : 0.8));
    this.volume = clamped;
    this.applyMasterGainSmooth();
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    this.applyMasterGainSmooth();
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
    this.foleyAtlas = null;
    this.flapBuffers = [];
    this.sampleOverrides.clear();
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

  private getFoleyAtlas(ctx: AudioContextLike): FoleyAtlasLayout {
    if (this.foleyAtlas) {
      return this.foleyAtlas;
    }
    const sr = Math.max(8000, ctx.sampleRate);
    const noiseLen = Math.max(1024, Math.floor(sr * 0.6));
    const noiseSeg = new Float32Array(noiseLen);
    let seed = 0x51a7b3cd;
    for (let i = 0; i < noiseLen; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      noiseSeg[i] = (seed / 0xffffffff) * 2 - 1;
    }
    const washiSeg = synthWashiTapeTear(sr, 0x71e3a109);
    const stampSeg = synthWoodenStampThump(sr, 0x57a90b11);
    const snapSeg = synthCardstockPopSnap(sr, 0x6a9e22f3);
    const clickSeg = synthClockworkTreadClick(sr, 0xc10c4077);
    const confettiSeg = synthPaperConfettiBurst(sr, 0xc0ffee55);

    const pad = Math.max(32, Math.floor(sr * 0.005));
    const ordered: [FoleyAtlasSliceKey, Float32Array][] = [
      ['noise', noiseSeg],
      ['washi_tear', washiSeg],
      ['wood_stamp', stampSeg],
      ['cardstock_snap', snapSeg],
      ['clockwork_click', clickSeg],
      ['confetti_burst', confettiSeg]
    ];
    let totalSamples = 0;
    for (const [, arr] of ordered) {
      totalSamples += arr.length + pad;
    }

    const buf = ctx.createBuffer(1, totalSamples, sr);
    const dest = buf.getChannelData(0);
    const slices = {} as Record<FoleyAtlasSliceKey, { readonly offsetSec: number; readonly durationSec: number }>;
    let cursor = 0;
    for (const [key, arr] of ordered) {
      dest.set(arr, cursor);
      slices[key] = {
        offsetSec: cursor / sr,
        durationSec: arr.length / sr
      };
      cursor += arr.length + pad;
    }

    this.foleyAtlas = { buffer: buf, slices };
    return this.foleyAtlas;
  }

  private playFoleySlice(
    ctx: AudioContextLike,
    sliceKey: FoleyAtlasSliceKey,
    startTime: number,
    gainPeak: number,
    pitchScale = 1,
    filterHz?: number
  ): void {
    if (!this.masterGain) return;
    const atlas = this.getFoleyAtlas(ctx);
    const meta = atlas.slices[sliceKey];
    const src = ctx.createBufferSource();
    src.buffer = atlas.buffer as unknown as AudioBuffer;
    const rate = Math.max(0.65, Math.min(1.45, pitchScale * this.nextPitchJitter(0.06)));
    if (src.playbackRate) {
      src.playbackRate.setValueAtTime(rate, startTime);
    }
    const g = ctx.createGain();
    const dur = meta.durationSec / rate;
    g.gain.setValueAtTime(0.0001, startTime);
    g.gain.linearRampToValueAtTime(gainPeak, startTime + Math.min(0.006, dur * 0.15));
    g.gain.exponentialRampToValueAtTime(0.0001, startTime + dur + 0.01);
    if (filterHz) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(filterHz, startTime);
      filter.Q.setValueAtTime(0.9, startTime);
      src.connect(filter);
      filter.connect(g);
    } else {
      src.connect(g);
    }
    g.connect(this.masterGain);
    src.start(startTime, meta.offsetSec, meta.durationSec);
    src.stop(startTime + dur + 0.015);
  }

  private playOverrideSample(ctx: AudioContextLike, cue: SoundCueId, now: number): boolean {
    if (!this.masterGain) return false;
    const sample = this.sampleOverrides.get(cue);
    if (!sample) return false;
    const src = ctx.createBufferSource();
    src.buffer = sample as unknown as AudioBuffer;
    const rate = this.nextPitchJitter(0.06);
    if (src.playbackRate) {
      src.playbackRate.setValueAtTime(rate, now);
    }
    const g = ctx.createGain();
    const dur = Math.max(0.05, (sample.duration ?? 0.35) / rate);
    g.gain.setValueAtTime(0.42, now);
    src.connect(g);
    g.connect(this.masterGain);
    src.start(now);
    src.stop(now + dur + 0.02);
    return true;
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
    if (src.playbackRate) {
      src.playbackRate.setValueAtTime(this.nextPitchJitter(0.05), now);
    }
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
    const atlas = this.getFoleyAtlas(ctx);
    src.buffer = atlas.buffer as unknown as AudioBuffer;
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
    src.start(startTime, atlas.slices.noise.offsetSec, Math.min(duration + 0.01, atlas.slices.noise.durationSec));
    src.stop(startTime + duration + 0.01);
  }

  private triggerCue(ctx: AudioContextLike, cue: SoundCueId, now: number): void {
    if (this.playOverrideSample(ctx, cue, now)) {
      return;
    }
    const jitter = this.nextPitchJitter(0.05);
    switch (cue) {
      case 'ui_tap':
        this.scheduleTone(ctx, now, 0.05, 'triangle', 520 * jitter, 310 * jitter, 0.20, 1500);
        this.playFoleySlice(ctx, 'cardstock_snap', now, 0.16, 1.15);
        break;
      case 'ui_cancel':
        this.scheduleTone(ctx, now, 0.07, 'triangle', 340 * jitter, 210 * jitter, 0.18, 1200);
        this.playFoleySlice(ctx, 'washi_tear', now, 0.13, 0.92, 1900);
        break;
      case 'ui_stamp':
        this.playFoleySlice(ctx, 'wood_stamp', now, 0.44, 1.0);
        this.scheduleTone(ctx, now, 0.10, 'sine', 160 * jitter, 58 * jitter, 0.26);
        break;
      case 'paper_flap':
        this.playWarmFlap(ctx, now, 0.24, true);
        break;
      case 'fog_peel':
        this.playWarmFlap(ctx, now, 0.18, false);
        break;
      case 'washi_tear':
        this.playFoleySlice(ctx, 'washi_tear', now, 0.30, 1.02);
        break;
      case 'capture_tick':
        this.playFoleySlice(ctx, 'washi_tear', now, 0.22, 1.08);
        this.playFoleySlice(ctx, 'wood_stamp', now + 0.045, 0.28, 1.14);
        this.scheduleTone(ctx, now + 0.05, 0.09, 'triangle', 466 * jitter, 523 * jitter, 0.16);
        break;
      case 'confetti_burst':
        this.playFoleySlice(ctx, 'confetti_burst', now, 0.36, 1.04);
        break;
      case 'damage_creak':
        this.playFoleySlice(ctx, 'washi_tear', now, 0.24, 0.78, 1500);
        this.scheduleTone(ctx, now + 0.02, 0.12, 'sawtooth', 175 * jitter, 118 * jitter, 0.12, 680);
        break;
      case 'turn_start':
        this.playFoleySlice(ctx, 'wood_stamp', now, 0.28, 1.05);
        this.scheduleTone(ctx, now + 0.02, 0.12, 'triangle', 440, 440, 0.20);
        this.scheduleTone(ctx, now + 0.10, 0.19, 'triangle', 587, 587, 0.24);
        break;
      case 'move_inf':
        this.playFoleySlice(ctx, 'cardstock_snap', now, 0.16, 1.18, 1650);
        this.scheduleNoise(ctx, now + 0.075, 0.045, 'bandpass', 690 * jitter, 1.6, 0.14);
        break;
      case 'move_tread':
        this.playFoleySlice(ctx, 'clockwork_click', now, 0.28, 0.96);
        this.scheduleTone(ctx, now, 0.22, 'sawtooth', 92 * jitter, 68 * jitter, 0.18, 340);
        break;
      case 'move_hover':
        this.scheduleNoise(ctx, now, 0.22, 'bandpass', 960 * jitter, 2.8, 0.20);
        this.playFoleySlice(ctx, 'washi_tear', now, 0.14, 0.85, 1600);
        this.scheduleTone(ctx, now, 0.22, 'sine', 210 * jitter, 290 * jitter, 0.12);
        break;
      case 'move_air':
        this.playFoleySlice(ctx, 'cardstock_snap', now, 0.18, 1.22);
        for (let i = 0; i < 3; i++) {
          this.scheduleNoise(ctx, now + i * 0.065, 0.05, 'bandpass', 1100 * jitter, 2.2, 0.16);
        }
        break;
      case 'fire_cannon':
        this.playFoleySlice(ctx, 'wood_stamp', now, 0.36, 0.82);
        this.scheduleTone(ctx, now, 0.22, 'sawtooth', 190 * jitter, 42 * jitter, 0.40, 720);
        this.scheduleNoise(ctx, now, 0.18, 'bandpass', 620 * jitter, 1.0, 0.30);
        break;
      case 'fire_rocket':
        this.playFoleySlice(ctx, 'washi_tear', now, 0.22, 1.18);
        this.scheduleTone(ctx, now, 0.26, 'sawtooth', 260 * jitter, 740 * jitter, 0.22, 1600);
        this.scheduleNoise(ctx, now, 0.26, 'bandpass', 1300 * jitter, 1.6, 0.26);
        break;
      case 'fire_mg':
        for (let i = 0; i < 3; i++) {
          this.scheduleNoise(ctx, now + i * 0.048, 0.036, 'bandpass', 1500 * jitter, 1.8, 0.22);
          this.scheduleTone(ctx, now + i * 0.048, 0.032, 'square', 280 * jitter, 130 * jitter, 0.12, 950);
        }
        break;
      case 'fire_artillery':
        // 低沉高抛发射闷响 + 炮弹升空/下坠呼啸哨音
        this.playFoleySlice(ctx, 'wood_stamp', now, 0.40, 0.74);
        this.scheduleTone(ctx, now, 0.25, 'sawtooth', 150 * jitter, 38 * jitter, 0.42, 620);
        this.scheduleNoise(ctx, now, 0.20, 'lowpass', 520 * jitter, 0.9, 0.30);
        this.scheduleTone(ctx, now + 0.09, 0.17, 'sine', 780 * jitter, 310 * jitter, 0.13);
        break;
      case 'fire_air':
        // 武装直升机掠袭气流嗖声 + 双联装点射
        this.scheduleNoise(ctx, now, 0.22, 'bandpass', 1240 * jitter, 2.2, 0.24);
        for (let i = 0; i < 2; i++) {
          this.scheduleTone(ctx, now + 0.03 + i * 0.06, 0.055, 'sawtooth', 340 * jitter, 155 * jitter, 0.18, 1280);
          this.scheduleNoise(ctx, now + 0.03 + i * 0.06, 0.045, 'bandpass', 1650 * jitter, 1.6, 0.20);
        }
        break;
      case 'fire_hover':
        // 气垫突击艇脉冲炮 + 水面气浪尾音
        this.playFoleySlice(ctx, 'washi_tear', now, 0.18, 1.12);
        this.scheduleTone(ctx, now, 0.18, 'triangle', 260 * jitter, 96 * jitter, 0.32);
        this.scheduleNoise(ctx, now + 0.02, 0.18, 'bandpass', 1050 * jitter, 2.0, 0.24);
        break;
      case 'explode':
        this.scheduleTone(ctx, now, 0.34, 'sine', 135 * jitter, 34 * jitter, 0.44);
        this.playFoleySlice(ctx, 'confetti_burst', now + 0.015, 0.40, 0.96);
        break;
      case 'capture':
        this.playFoleySlice(ctx, 'cardstock_snap', now, 0.30, 1.06);
        this.scheduleTone(ctx, now, 0.10, 'triangle', 523, 523, 0.24);
        this.scheduleTone(ctx, now + 0.085, 0.16, 'triangle', 659, 659, 0.28);
        break;
      case 'build':
        this.playFoleySlice(ctx, 'cardstock_snap', now, 0.26, 0.98);
        this.playFoleySlice(ctx, 'clockwork_click', now + 0.04, 0.20, 1.12);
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
      case 'hit_heavy':
        this.playFoleySlice(ctx, 'wood_stamp', now, 0.32, 0.78);
        this.scheduleTone(ctx, now, 0.18, 'sine', 165 * jitter, 38 * jitter, 0.48);
        this.scheduleTone(ctx, now + 0.012, 0.09, 'sawtooth', 310 * jitter, 82 * jitter, 0.22, 980);
        this.scheduleNoise(ctx, now, 0.14, 'lowpass', 920 * jitter, 0.9, 0.34);
        break;
      case 'victory':
        this.playFoleySlice(ctx, 'wood_stamp', now, 0.30, 1.0);
        this.playFoleySlice(ctx, 'confetti_burst', now + 0.12, 0.26, 1.08);
        this.scheduleTone(ctx, now, 0.14, 'triangle', 523, 523, 0.24);
        this.scheduleTone(ctx, now + 0.11, 0.14, 'triangle', 659, 659, 0.24);
        this.scheduleTone(ctx, now + 0.22, 0.28, 'triangle', 784, 784, 0.30);
        break;
    }
  }

  /**
   * 战术连携递增五声音阶印章提示音（Combo Meter 听觉升级反馈）。
   */
  public playChainChime(chainCount: number): void {
    if (this.muted || this.volume <= 0) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
    const idx = Math.max(0, Math.min(scale.length - 1, Math.floor(chainCount) - 2));
    const rootFreq = scale[idx]!;
    this.playFoleySlice(ctx, 'wood_stamp', now, 0.22, 1.0 + idx * 0.06);
    this.scheduleTone(ctx, now, 0.10, 'triangle', rootFreq, rootFreq * 1.02, 0.22);
    this.scheduleTone(ctx, now + 0.075, 0.16, 'triangle', rootFreq * 1.25, rootFreq * 1.26, 0.24);
  }

  /**
   * 险中求胜军费嘉奖清脆金属硬币/印章音。
   */
  public playBountyChime(): void {
    if (this.muted || this.volume <= 0) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playFoleySlice(ctx, 'cardstock_snap', now, 0.20, 1.14);
    this.scheduleTone(ctx, now, 0.08, 'triangle', 659.25, 659.25, 0.20);
    this.scheduleTone(ctx, now + 0.065, 0.14, 'triangle', 987.77, 1046.5, 0.24);
  }
}
