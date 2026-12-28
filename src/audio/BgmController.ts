import type { FactionId } from '../core/types';
import type { SceneViewMode } from '../render/SceneRenderer';

export type BgmTrackId =
  | 'bgm_menu'
  | 'bgm_interlude'
  | 'bgm_frontline'
  | 'bgm_crimson'
  | 'bgm_verdant'
  | 'bgm_azure'
  | 'bgm_amber'
  | 'bgm_soot'
  | 'bgm_crisis'
  | 'bgm_boss'
  | 'bgm_victory';

export interface BgmTrackProfile {
  readonly url: string;
  readonly playbackRate: number;
  readonly volumeTrim: number;
  readonly startOffsetSec: number;
}

export const BGM_TRACK_PROFILES: Readonly<Record<BgmTrackId, BgmTrackProfile>> = {
  bgm_menu: {
    url: '/assets/audio/bgm_menu.mp3',
    playbackRate: 1.0,
    volumeTrim: 1.0,
    startOffsetSec: 0
  },
  bgm_interlude: {
    url: '/assets/audio/bgm_menu.mp3',
    playbackRate: 0.92,
    volumeTrim: 0.88,
    startOffsetSec: 12
  },
  bgm_frontline: {
    url: '/assets/audio/bgm_frontline.mp3',
    playbackRate: 1.0,
    volumeTrim: 1.0,
    startOffsetSec: 0
  },
  bgm_crimson: {
    url: '/assets/audio/bgm_frontline.mp3',
    playbackRate: 1.02,
    volumeTrim: 1.0,
    startOffsetSec: 0
  },
  bgm_verdant: {
    url: '/assets/audio/bgm_frontline.mp3',
    playbackRate: 0.96,
    volumeTrim: 0.94,
    startOffsetSec: 16
  },
  bgm_azure: {
    url: '/assets/audio/bgm_frontline.mp3',
    playbackRate: 1.04,
    volumeTrim: 0.96,
    startOffsetSec: 28
  },
  bgm_amber: {
    url: '/assets/audio/bgm_frontline.mp3',
    playbackRate: 0.98,
    volumeTrim: 0.96,
    startOffsetSec: 40
  },
  bgm_soot: {
    url: '/assets/audio/bgm_boss.mp3',
    playbackRate: 0.94,
    volumeTrim: 0.92,
    startOffsetSec: 14
  },
  bgm_crisis: {
    url: '/assets/audio/bgm_boss.mp3',
    playbackRate: 1.06,
    volumeTrim: 1.0,
    startOffsetSec: 24
  },
  bgm_boss: {
    url: '/assets/audio/bgm_boss.mp3',
    playbackRate: 1.0,
    volumeTrim: 1.0,
    startOffsetSec: 0
  },
  bgm_victory: {
    url: '/assets/audio/bgm_menu.mp3',
    playbackRate: 1.06,
    volumeTrim: 0.96,
    startOffsetSec: 26
  }
};

export const BGM_TRACK_URLS: Readonly<Record<BgmTrackId, string>> = {
  bgm_menu: BGM_TRACK_PROFILES.bgm_menu.url,
  bgm_interlude: BGM_TRACK_PROFILES.bgm_interlude.url,
  bgm_frontline: BGM_TRACK_PROFILES.bgm_frontline.url,
  bgm_crimson: BGM_TRACK_PROFILES.bgm_crimson.url,
  bgm_verdant: BGM_TRACK_PROFILES.bgm_verdant.url,
  bgm_azure: BGM_TRACK_PROFILES.bgm_azure.url,
  bgm_amber: BGM_TRACK_PROFILES.bgm_amber.url,
  bgm_soot: BGM_TRACK_PROFILES.bgm_soot.url,
  bgm_crisis: BGM_TRACK_PROFILES.bgm_crisis.url,
  bgm_boss: BGM_TRACK_PROFILES.bgm_boss.url,
  bgm_victory: BGM_TRACK_PROFILES.bgm_victory.url
};

export const DEFAULT_BGM_VOLUME = 0.28;
export const DEFAULT_BGM_FADE_MS = 500;
const FADE_TICK_MS = 25;

export interface BgmSceneContext {
  readonly viewMode: SceneViewMode;
  readonly titleOpen: boolean;
  readonly launcherOpen: boolean;
  readonly interludeOpen?: boolean;
  readonly mapId: string;
  readonly hasBoss: boolean;
  readonly theaterFaction?: FactionId;
  readonly isCrisis?: boolean;
  readonly isVictory?: boolean;
}

const FACTION_BGM_MAP: Readonly<Record<FactionId, BgmTrackId>> = {
  crimson: 'bgm_crimson',
  verdant: 'bgm_verdant',
  azure: 'bgm_azure',
  amber: 'bgm_amber',
  soot: 'bgm_soot'
};

export function resolveActiveBgmTrack(ctx: BgmSceneContext): BgmTrackId {
  if (ctx.titleOpen || ctx.launcherOpen || ctx.viewMode !== 'match') {
    return 'bgm_menu';
  }
  if (ctx.interludeOpen) {
    return 'bgm_interlude';
  }
  if (ctx.isVictory) {
    return 'bgm_victory';
  }
  if (ctx.mapId === 'campaign_2_4' || ctx.hasBoss) {
    return 'bgm_boss';
  }
  if (ctx.isCrisis) {
    return 'bgm_crisis';
  }
  if (ctx.theaterFaction) {
    return FACTION_BGM_MAP[ctx.theaterFaction];
  }
  return 'bgm_frontline';
}

export interface AudioElementLike {
  src: string;
  loop: boolean;
  volume: number;
  muted: boolean;
  currentTime: number;
  playbackRate?: number;
  preservesPitch?: boolean;
  readonly paused: boolean;
  preload?: string;
  play(): Promise<void> | void;
  pause(): void;
}

export interface BgmControllerOptions {
  readonly maxVolume?: number;
  readonly fadeMs?: number;
  readonly autoTick?: boolean;
  readonly createAudio?: (src: string) => AudioElementLike | null;
}

interface TrackSlot {
  readonly id: BgmTrackId;
  readonly el: AudioElementLike;
  currentVol: number;
  startVol: number;
  targetVol: number;
  elapsedMs: number;
  durationMs: number;
  resetOnStop: boolean;
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function defaultCreateAudio(src: string): AudioElementLike | null {
  try {
    const AudioCtor = (globalThis as { Audio?: new (url?: string) => AudioElementLike }).Audio;
    if (typeof AudioCtor !== 'function') {
      return null;
    }
    const el = new AudioCtor(src);
    el.loop = true;
    el.preload = 'auto';
    el.volume = 0;
    el.muted = false;
    return el;
  } catch {
    return null;
  }
}

/**
 * 轻量三曲目 BGM 控制器：支持循环播放、500ms 交叉淡入淡出、首次用户交互解锁、静音状态复用与无头浏览器零报错兜底。
 */
export class BgmController {
  private readonly maxVolume: number;
  private readonly fadeMs: number;
  private readonly autoTick: boolean;
  private readonly createAudio: (src: string) => AudioElementLike | null;
  private readonly slots = new Map<BgmTrackId, TrackSlot>();

  private unlocked = false;
  private muted = false;
  private volumeScale = 1.0;
  private disposed = false;
  private currentTrack: BgmTrackId | null = null;
  private timerId: ReturnType<typeof setInterval> | null = null;

  constructor(options: BgmControllerOptions = {}) {
    this.maxVolume = clamp01(options.maxVolume ?? DEFAULT_BGM_VOLUME);
    this.fadeMs = Math.max(0, options.fadeMs ?? DEFAULT_BGM_FADE_MS);
    this.autoTick = options.autoTick ?? true;
    this.createAudio = options.createAudio ?? defaultCreateAudio;
  }

  public getCurrentTrack(): BgmTrackId | null {
    return this.currentTrack;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public getVolumeScale(): number {
    return this.volumeScale;
  }

  public setVolumeScale(scale: number): void {
    const clamped = clamp01(Number.isFinite(scale) ? scale : 1);
    if (this.disposed || Math.abs(this.volumeScale - clamped) < 0.001) {
      return;
    }
    this.volumeScale = clamped;
    const effective = this.getEffectiveMaxVolume();
    for (const [id, slot] of this.slots) {
      if (id === this.currentTrack && !this.muted && this.unlocked) {
        slot.targetVol = effective;
        if (slot.elapsedMs >= slot.durationMs) {
          slot.currentVol = effective;
          try {
            slot.el.volume = effective;
          } catch {
            // 忽略只读 volume 环境异常
          }
        }
      }
    }
  }

  private getEffectiveMaxVolume(track: BgmTrackId = this.currentTrack ?? 'bgm_menu'): number {
    const trim = BGM_TRACK_PROFILES[track]?.volumeTrim ?? 1;
    return clamp01(this.maxVolume * this.volumeScale * trim);
  }

  public isUnlocked(): boolean {
    return this.unlocked;
  }

  public unlock(): void {
    if (this.disposed) {
      return;
    }
    const wasUnlocked = this.unlocked;
    this.unlocked = true;
    if (this.muted || this.currentTrack === null) {
      return;
    }
    const active = this.ensureSlot(this.currentTrack);
    if (!active) {
      return;
    }
    if (!wasUnlocked || active.el.paused) {
      active.el.muted = false;
      this.beginFade(active, this.getEffectiveMaxVolume(this.currentTrack), false);
      this.safePlay(active);
      this.ensureTimerState();
    }
  }

  public setTrack(track: BgmTrackId | null): void {
    if (this.disposed) {
      return;
    }
    if (track === this.currentTrack) {
      if (track !== null && this.unlocked && !this.muted) {
        const slot = this.ensureSlot(track);
        if (slot && (slot.el.paused || slot.targetVol !== this.getEffectiveMaxVolume())) {
          slot.el.muted = false;
          this.beginFade(slot, this.getEffectiveMaxVolume(), false);
          this.safePlay(slot);
          this.ensureTimerState();
        }
      }
      return;
    }

    this.currentTrack = track;
    if (track !== null) {
      this.ensureSlot(track);
    }

    for (const [id, slot] of this.slots) {
      if (id === track && this.unlocked && !this.muted) {
        slot.el.muted = false;
        this.beginFade(slot, this.getEffectiveMaxVolume(), false);
        if (slot.el.paused) {
          this.safePlay(slot);
        }
      } else if (slot.currentVol > 0.001 && !slot.el.paused && !this.muted && this.fadeMs > 0) {
        this.beginFade(slot, 0, id !== track);
      } else {
        this.stopSlotImmediately(slot, id !== track);
      }
    }
    this.ensureTimerState();
  }

  public setMuted(muted: boolean): void {
    if (this.disposed || this.muted === muted) {
      return;
    }
    this.muted = muted;
    if (muted) {
      this.clearTimer();
      for (const slot of this.slots.values()) {
        slot.el.muted = true;
        this.stopSlotImmediately(slot, false);
      }
      return;
    }

    for (const slot of this.slots.values()) {
      slot.el.muted = false;
    }
    if (this.unlocked && this.currentTrack !== null) {
      const active = this.ensureSlot(this.currentTrack);
      if (active) {
        this.beginFade(active, this.getEffectiveMaxVolume(), false);
        this.safePlay(active);
        this.ensureTimerState();
      }
    }
  }

  public step(dtMs: number): void {
    if (this.disposed) {
      return;
    }
    const safeDt = Math.max(0, dtMs);
    let anyActiveFade = false;

    for (const slot of this.slots.values()) {
      if (slot.elapsedMs < slot.durationMs) {
        slot.elapsedMs = Math.min(slot.durationMs, slot.elapsedMs + safeDt);
        const t = slot.durationMs <= 0 ? 1 : slot.elapsedMs / slot.durationMs;
        slot.currentVol = slot.startVol + (slot.targetVol - slot.startVol) * t;
        try {
          slot.el.volume = this.muted ? 0 : clamp01(slot.currentVol);
        } catch {
          // 忽略只读 volume 环境异常
        }
        if (slot.elapsedMs < slot.durationMs) {
          anyActiveFade = true;
        } else if (slot.targetVol <= 0.0001) {
          this.stopSlotImmediately(slot, slot.resetOnStop);
        }
      }
    }

    if (!anyActiveFade) {
      this.clearTimer();
    }
  }

  public dispose(): void {
    this.disposed = true;
    this.clearTimer();
    for (const slot of this.slots.values()) {
      this.stopSlotImmediately(slot, true);
    }
    this.slots.clear();
  }

  private ensureSlot(track: BgmTrackId): TrackSlot | null {
    const existing = this.slots.get(track);
    if (existing) {
      return existing;
    }
    const el = this.createAudio(BGM_TRACK_URLS[track]);
    if (!el) {
      return null;
    }
    const profile = BGM_TRACK_PROFILES[track];
    el.loop = true;
    el.muted = this.muted;
    el.volume = 0;
    try {
      if (profile.playbackRate !== 1 && typeof el.playbackRate === 'number') {
        el.playbackRate = profile.playbackRate;
      }
      if (typeof el.preservesPitch === 'boolean') {
        el.preservesPitch = true;
      }
      if (profile.startOffsetSec > 0) {
        el.currentTime = profile.startOffsetSec;
      }
    } catch {
      // 忽略只读媒体属性环境异常
    }
    const created: TrackSlot = {
      id: track,
      el,
      currentVol: 0,
      startVol: 0,
      targetVol: 0,
      elapsedMs: 0,
      durationMs: 0,
      resetOnStop: false
    };
    this.slots.set(track, created);
    return created;
  }

  private beginFade(slot: TrackSlot, targetVol: number, resetOnStop: boolean): void {
    const clampedTarget = clamp01(targetVol);
    if (this.fadeMs <= 0) {
      slot.currentVol = clampedTarget;
      slot.startVol = clampedTarget;
      slot.targetVol = clampedTarget;
      slot.elapsedMs = 0;
      slot.durationMs = 0;
      slot.resetOnStop = resetOnStop;
      try {
        slot.el.volume = this.muted ? 0 : clampedTarget;
      } catch {
        // 忽略环境异常
      }
      if (clampedTarget <= 0.0001) {
        this.stopSlotImmediately(slot, resetOnStop);
      }
      return;
    }
    slot.startVol = slot.currentVol;
    slot.targetVol = clampedTarget;
    slot.elapsedMs = 0;
    slot.durationMs = this.fadeMs;
    slot.resetOnStop = resetOnStop;
    try {
      slot.el.volume = this.muted ? 0 : clamp01(slot.currentVol);
    } catch {
      // 忽略环境异常
    }
  }

  private stopSlotImmediately(slot: TrackSlot, resetTime: boolean): void {
    slot.currentVol = 0;
    slot.startVol = 0;
    slot.targetVol = 0;
    slot.elapsedMs = slot.durationMs;
    slot.resetOnStop = false;
    try {
      slot.el.volume = 0;
      if (!slot.el.paused) {
        slot.el.pause();
      }
      if (resetTime) {
        slot.el.currentTime = 0;
      }
    } catch {
      // 无头浏览器兜底静默处理
    }
  }

  private safePlay(slot: TrackSlot): void {
    try {
      const result = slot.el.play();
      if (result && typeof (result as Promise<void>).catch === 'function') {
        void (result as Promise<void>).catch(() => {
          if (!this.disposed) {
            this.unlocked = false;
            this.stopSlotImmediately(slot, false);
          }
        });
      }
    } catch {
      this.unlocked = false;
      this.stopSlotImmediately(slot, false);
    }
  }

  private ensureTimerState(): void {
    if (!this.autoTick || this.disposed) {
      return;
    }
    const needsTick = Array.from(this.slots.values()).some(
      (slot) => slot.elapsedMs < slot.durationMs
    );
    if (!needsTick) {
      this.clearTimer();
      return;
    }
    if (this.timerId === null) {
      this.timerId = setInterval(() => {
        this.step(FADE_TICK_MS);
      }, FADE_TICK_MS);
    }
  }

  private clearTimer(): void {
    if (this.timerId !== null) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
  }
}
