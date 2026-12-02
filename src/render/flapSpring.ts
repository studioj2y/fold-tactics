/**
 * 源自 xikhar/papercraft 的折痕铰链弹簧物理（240Hz 子步积分 + 4.5Hz 锁存余震）：
 * 从平折贴地（p = 0，对应约 -85° 倾角）弹起至直立（p = 1，0°），
 * 带 8%–15% 自然纸板过冲与两次衰减微颤，并在约 0.65–0.90s 内完全静止。
 */
export interface FlapSpringOptions {
  readonly p?: number;
  readonly size?: number;
  readonly jitter?: number;
  readonly delaySec?: number;
}

export class FlapSpring {
  public p: number;
  public v = 0;
  public target: 0 | 1;
  public locked: boolean;
  public atRest: boolean;
  private delayRemaining: number;

  private readonly kUp: number;
  private readonly cUp: number;
  private readonly wL: number;
  private readonly zL: number;
  private readonly dragL: number;
  private readonly fricL: number;
  private readonly kDn: number;
  private readonly cDn: number;
  private readonly gDn: number;
  private readonly antic: number;
  private readonly rest = 0.25;
  private readonly minBounce: number;

  constructor(opts: FlapSpringOptions = {}) {
    const p0 = opts.p ?? 0;
    const size = opts.size ?? 0.4;
    const jitter = opts.jitter ?? 0;
    const t = Math.min(1, Math.max(0, (size - 0.12) / 0.58));
    const fs = (1.14 + (0.88 - 1.14) * t) * (1 + jitter * 0.03);
    const wob = 1 + t;

    this.p = p0;
    this.target = p0 >= 1 ? 1 : 0;
    this.locked = p0 >= 1;
    this.atRest = true;
    this.delayRemaining = Math.max(0, opts.delaySec ?? 0);

    this.kUp = 62 * fs * fs;
    this.cUp = 5 * fs * (1 - 0.5 * t);
    this.wL = 2 * Math.PI * 4.5 * (1 + jitter * 0.03);
    this.zL = 0.04 / Math.sqrt(wob);
    this.dragL = 3.5 / Math.sqrt(wob);
    this.fricL = 2.2 * fs * (1 + 0.8 * t);
    this.kDn = 10 * fs * fs;
    this.cDn = 4.5 * fs;
    this.gDn = 5 * fs * fs;
    this.antic = 1.2 * fs;
    this.minBounce = 0.5 * fs;
  }

  public set(target: 0 | 1): void {
    if (target === this.target && !this.atRest) {
      return;
    }
    if (target === 0 && this.atRest && this.p >= 1) {
      this.v = this.antic;
    }
    this.target = target;
    this.atRest = false;
    if (target === 0) {
      this.locked = false;
    }
  }

  public step(dt: number): number {
    if (dt <= 0 || this.atRest) {
      return this.p;
    }
    let simDt = dt;
    if (this.delayRemaining > 0) {
      if (simDt <= this.delayRemaining) {
        this.delayRemaining -= simDt;
        return this.p;
      }
      simDt -= this.delayRemaining;
      this.delayRemaining = 0;
    }

    const n = Math.max(1, Math.ceil(simDt * 240));
    const h = simDt / n;
    for (let i = 0; i < n && !this.atRest; i++) {
      let a: number;
      if (this.target === 1) {
        if (!this.locked && this.p >= 1) {
          this.locked = true;
        }
        a = this.locked
          ? -this.wL * this.wL * (this.p - 1) -
            (2 * this.zL * this.wL + this.dragL * Math.abs(this.v) + this.fricL / (Math.abs(this.v) + 0.05)) *
              this.v
          : this.kUp * (1 - this.p) - this.cUp * this.v;
      } else {
        a = -this.kDn * this.p - this.cDn * this.v - this.gDn;
        if (this.v > 0) {
          a -= this.cUp * this.v * Math.min(1, this.p);
        }
        if (this.p > 1) {
          a -= this.wL * this.wL * (this.p - 1) + 2 * this.zL * this.wL * this.v;
        }
      }
      this.v += a * h;
      this.p += this.v * h;
      if (this.p <= 0 && this.target === 0) {
        this.p = 0;
        this.v = this.v < -this.minBounce ? -this.v * this.rest : 0;
        if (this.v === 0) {
          this.atRest = true;
        }
      }
      if (this.target === 1 && Math.abs(this.p - 1) < 0.002 && Math.abs(this.v) < 0.024) {
        this.p = 1;
        this.v = 0;
        this.atRest = true;
      }
    }
    return this.p;
  }
}

export function flapProgressToRad(p: number, foldDeg = -85): number {
  return ((foldDeg * Math.PI) / 180) * (1 - p);
}
