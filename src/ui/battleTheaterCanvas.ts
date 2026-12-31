import type { FactionId, WeatherType } from '../core/types';
import type { WeaponFxProfile } from '../render/PaperFxPool';

interface TheaterProjectile {
  sx: number;
  sy: number;
  ex: number;
  ey: number;
  delay: number;
  age: number;
  life: number;
  arcH: number;
  width: number;
  length: number;
  color: string;
  coreColor: string;
  kind: 'beam' | 'shell' | 'rocket' | 'high_drop';
}

interface TheaterExplosion {
  x: number;
  y: number;
  delay: number;
  age: number;
  life: number;
  maxR: number;
  colorOuter: string;
  colorInner: string;
  spiky: boolean;
}

interface TheaterParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vrot: number;
  w: number;
  h: number;
  gravity: number;
  color: string;
  delay: number;
  age: number;
  life: number;
  kind: 'confetti' | 'smoke' | 'shell_casing' | 'spark';
}

interface TheaterFlash {
  delay: number;
  age: number;
  life: number;
  alpha: number;
  side: 'left' | 'right' | 'both';
}

export interface BattleTheaterFxPlan {
  readonly attackerProfile: WeaponFxProfile;
  readonly defenderProfile: WeaponFxProfile;
  readonly attackerFaction: FactionId;
  readonly defenderFaction: FactionId;
  readonly weather: WeatherType;
  readonly fireDelaySec: number;
  readonly impactDelaySec: number;
  readonly counterFireDelaySec: number | null;
  readonly counterImpactDelaySec: number | null;
  readonly damageDealt: number;
  readonly counterDamage: number;
  readonly defenderDestroyed: boolean;
  readonly attackerDestroyed: boolean;
  readonly attackerSlots: number;
  readonly defenderSlots: number;
}

const FACTION_CONFETTI_COLORS: Readonly<Record<FactionId, readonly string[]>> = {
  crimson: ['#C94A40', '#E88B68', '#FAF2DC', '#F2C14E'],
  azure: ['#4A82B0', '#8CC4E4', '#FAF2DC', '#F2C14E'],
  amber: ['#D89B2B', '#F4CE74', '#FAF2DC', '#B85430'],
  verdant: ['#478452', '#8BC28B', '#FAF2DC', '#E8B84B'],
  soot: ['#685780', '#A392BA', '#E6DFD6', '#D4663B']
};

/**
 * 60fps 独立 Canvas 2D 华丽立体书交战特效引擎（零 WebGL 开销）：
 * - 按武器家族渲染炮口火球、跨缝弹道、高抛空降火柱、弹壳抛飞；
 * - 命中瞬间触发暖白顿帧闪光、多层漫画纸艺爆炸云、阵营彩纸屑飞舞；
 * - 叠加实时天气前景粒子（雨丝/雪片/风沙/雷暴/暖阳微尘）。
 */
export class BattleTheaterFxRunner {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly plan: BattleTheaterFxPlan;
  private readonly projectiles: TheaterProjectile[] = [];
  private readonly explosions: TheaterExplosion[] = [];
  private readonly particles: TheaterParticle[] = [];
  private readonly flashes: TheaterFlash[] = [];
  private rafId: number | null = null;
  private startNow = 0;
  private lastNow = 0;
  private elapsed = 0;
  private width = 960;
  private height = 420;
  private disposed = false;

  constructor(canvas: HTMLCanvasElement, plan: BattleTheaterFxPlan) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.plan = plan;
    this.resize();
    this.buildTimeline();
  }

  public resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(320, Math.round(rect.width || 920));
    const h = Math.max(200, Math.round(rect.height || 380));
    this.width = w;
    this.height = h;
    if (this.canvas.width !== Math.round(w * dpr) || this.canvas.height !== Math.round(h * dpr)) {
      this.canvas.width = Math.round(w * dpr);
      this.canvas.height = Math.round(h * dpr);
    }
    if (this.ctx) {
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }

  public start(): void {
    if (this.rafId !== null || this.disposed) return;
    this.startNow = performance.now();
    this.lastNow = this.startNow;
    // 立刻绘制首帧（含天气与初始状态）
    this.renderFrame();
    const tick = (now: number): void => {
      if (this.disposed) return;
      this.lastNow = now;
      // 使用真实壁钟时间驱动阶段触发，确保与 React 阶段切换、音效和任意帧率设备毫秒级同步
      this.elapsed = Math.max(0, (now - this.startNow) / 1000);
      this.renderFrame();
      this.rafId = window.requestAnimationFrame(tick);
    };
    this.rafId = window.requestAnimationFrame(tick);
  }

  public dispose(): void {
    this.disposed = true;
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.ctx) {
      this.ctx.clearRect(0, 0, this.width, this.height);
    }
  }

  private buildTimeline(): void {
    const p = this.plan;
    this.scheduleVolley(
      'left_to_right',
      p.attackerProfile,
      p.defenderFaction,
      p.fireDelaySec,
      p.impactDelaySec,
      p.damageDealt,
      p.defenderDestroyed,
      p.attackerSlots
    );

    if (p.counterFireDelaySec !== null && p.counterImpactDelaySec !== null && p.counterDamage > 0) {
      this.scheduleVolley(
        'right_to_left',
        p.defenderProfile,
        p.attackerFaction,
        p.counterFireDelaySec,
        p.counterImpactDelaySec,
        p.counterDamage,
        p.attackerDestroyed,
        Math.max(1, Math.min(p.defenderSlots, 3))
      );
    }
  }

  private scheduleVolley(
    dir: 'left_to_right' | 'right_to_left',
    profile: WeaponFxProfile,
    targetFaction: FactionId,
    fireSec: number,
    hitSec: number,
    damage: number,
    destroyed: boolean,
    slots: number
  ): void {
    const isLTR = dir === 'left_to_right';
    const w = this.width;
    const h = this.height;
    const originX = isLTR ? w * 0.30 : w * 0.70;
    const targetX = isLTR ? w * 0.72 : w * 0.28;
    const dirSign = isLTR ? 1 : -1;
    const flightDur = Math.max(0.16, hitSec - fireSec);
    const volleyCount =
      profile === 'mg_burst'
        ? Math.max(5, slots * 2)
        : profile === 'rocket_salvo'
          ? 6
          : profile === 'artillery_arc'
            ? 3
            : profile === 'air_dive'
              ? 4
              : Math.max(2, Math.min(4, slots));

    // 1) 发射端火球与烟团 + 弹道
    for (let i = 0; i < volleyCount; i++) {
      const stagger =
        profile === 'mg_burst'
          ? i * 0.045
          : profile === 'rocket_salvo'
            ? i * 0.055
            : i * 0.065;
      const laneOffset = ((i % 3) - 1) * (h * 0.085);
      const sx = originX + (i % 2 === 0 ? -w * 0.035 : w * 0.025) * dirSign;
      const sy =
        profile === 'air_dive'
          ? h * 0.34 + laneOffset * 0.6
          : h * 0.64 + laneOffset;
      const ex = targetX + ((i % 3) - 1) * (w * 0.055);
      const ey = h * 0.65 + (((i + 1) % 3) - 1) * (h * 0.08);
      const shotDelay = fireSec + stagger;

      // 炮口火球爆发（紧凑精致，不遮挡整队坦克轮廓）
      this.explosions.push({
        x: sx + dirSign * 22,
        y: sy - 4,
        delay: shotDelay,
        age: 0,
        life: profile === 'mg_burst' ? 0.12 : 0.19,
        maxR: profile === 'mg_burst' ? 16 : profile === 'heavy_cannon' || profile === 'boss_cannon' ? 28 : 23,
        colorOuter: profile === 'hover_skirmish' ? '#63BCE0' : '#E35B35',
        colorInner: '#FFF4C8',
        spiky: true
      });

      // 炮口烟圈
      for (let s = 0; s < 2; s++) {
        this.particles.push({
          x: sx + dirSign * (14 + s * 10),
          y: sy - 6 + s * 5,
          vx: dirSign * (35 + s * 28),
          vy: -28 - s * 18,
          rot: i * 0.7,
          vrot: 1.5,
          w: 18 + s * 8,
          h: 18 + s * 8,
          gravity: -18,
          color: s === 0 ? '#FAF4E6' : '#E5DAC4',
          delay: shotDelay,
          age: 0,
          life: 0.48 + s * 0.14,
          kind: 'smoke'
        });
      }

      if (profile === 'mg_burst') {
        // 抛飞金色纸弹壳
        this.particles.push({
          x: sx - dirSign * 8,
          y: sy - 8,
          vx: -dirSign * (55 + (i % 3) * 26),
          vy: -135 - (i % 2) * 35,
          rot: i * 0.9,
          vrot: dirSign * 12,
          w: 8,
          h: 4,
          gravity: 460,
          color: '#F2C14E',
          delay: shotDelay,
          age: 0,
          life: 0.52,
          kind: 'shell_casing'
        });
      }

      if (profile === 'artillery_arc' || profile === 'rocket_salvo') {
        // 两段式华丽曲射：前半段冲出上边界，后半段从目标侧高空垂直/大斜角砸落！
        const climbDur = Math.max(0.14, flightDur * 0.46);
        const dropDur = Math.max(0.16, flightDur * 0.54);
        this.projectiles.push({
          sx,
          sy,
          ex: sx + dirSign * (w * 0.24),
          ey: -32,
          delay: shotDelay,
          age: 0,
          life: climbDur,
          arcH: 26,
          width: profile === 'artillery_arc' ? 8 : 6,
          length: profile === 'artillery_arc' ? 42 : 34,
          color: '#E35B35',
          coreColor: '#FFF5CE',
          kind: 'rocket'
        });
        this.projectiles.push({
          sx: ex - dirSign * (w * 0.10),
          sy: -36,
          ex,
          ey,
          delay: shotDelay + climbDur * 0.88,
          age: 0,
          life: dropDur,
          arcH: 0,
          width: profile === 'artillery_arc' ? 9 : 7,
          length: profile === 'artillery_arc' ? 52 : 40,
          color: '#D64234',
          coreColor: '#FFF5CE',
          kind: 'high_drop'
        });
      } else {
        this.projectiles.push({
          sx: sx + dirSign * 14,
          sy,
          ex,
          ey,
          delay: shotDelay,
          age: 0,
          life: Math.max(0.13, flightDur * 0.82),
          arcH: profile === 'air_dive' ? -14 : 10,
          width:
            profile === 'mg_burst'
              ? 4
              : profile === 'boss_cannon'
                ? 11
                : profile === 'heavy_cannon'
                  ? 8
                  : 6,
          length: profile === 'mg_burst' ? 48 : 74,
          color: profile === 'hover_skirmish' ? '#5CBEE0' : '#E86138',
          coreColor: '#FFF8DE',
          kind: profile === 'mg_burst' ? 'beam' : 'shell'
        });
      }
    }

    // 2) 命中瞬间：暖白顿帧冲击闪光 + 克制分档的纸艺爆炸云 + 阵营彩纸爆发（保证编队与战损残骸清晰可见）
    const impactSide = isLTR ? 'right' : 'left';
    const isGlancing = damage < 18 && !destroyed;
    this.flashes.push({
      delay: hitSec,
      age: 0,
      life: destroyed || damage >= 60 ? 0.14 : isGlancing ? 0.08 : 0.10,
      alpha: destroyed || damage >= 60 ? 0.44 : isGlancing ? 0.18 : 0.28,
      side: impactSide
    });

    const blastCount = isGlancing ? 1 : destroyed ? 4 : damage >= 55 ? 3 : 2;
    for (let b = 0; b < blastCount; b++) {
      const bx = targetX + ((b % 3) - 1) * (w * 0.058) + (b >= 3 ? dirSign * 16 : 0);
      const by = h * 0.60 + (((b + 1) % 3) - 1) * (h * 0.075);
      const bDelay = hitSec + b * 0.05;
      this.explosions.push({
        x: bx,
        y: by,
        delay: bDelay,
        age: 0,
        life: isGlancing ? 0.22 : 0.34 + (b % 2) * 0.08,
        maxR: isGlancing
          ? 24
          : (destroyed ? 48 : damage >= 55 ? 42 : 34) * (b === 0 ? 1.12 : 0.84),
        colorOuter: profile === 'hover_skirmish' ? '#5CAED1' : '#D64537',
        colorInner: '#F9DC82',
        spiky: isGlancing || b % 2 === 0
      });
    }

    // 漫天翻飞彩纸屑与火星（按受击方阵营配色）
    const palette = FACTION_CONFETTI_COLORS[targetFaction];
    const confettiCount = isGlancing ? 8 : destroyed ? 38 : damage >= 50 ? 26 : 16;
    for (let c = 0; c < confettiCount; c++) {
      const ang = (c / confettiCount) * Math.PI * 2 + (c % 5) * 0.13;
      const spd = 120 + (c % 7) * 52;
      this.particles.push({
        x: targetX + ((c % 5) - 2) * 18,
        y: h * 0.60 + ((c % 3) - 1) * 16,
        vx: Math.cos(ang) * spd + dirSign * 75,
        vy: Math.sin(ang) * spd - 165,
        rot: c * 0.6,
        vrot: (c % 2 === 0 ? 1 : -1) * (5 + (c % 5) * 2),
        w: 9 + (c % 4) * 3,
        h: 6 + (c % 3) * 3,
        gravity: 390,
        color: palette[c % palette.length]!,
        delay: hitSec + (c % 4) * 0.025,
        age: 0,
        life: 0.78 + (c % 4) * 0.18,
        kind: c % 5 === 0 ? 'spark' : 'confetti'
      });
    }
  }

  private renderFrame(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const w = this.width;
    const h = this.height;
    ctx.clearRect(0, 0, w, h);

    // 1) 天气前景氛围粒子
    this.drawWeatherLayer(ctx, w, h);

    // 1.5) 命中后持续战火硝烟、彩纸与暖金星芒（纯相位函数驱动，任何帧率与停帧阶段皆丝滑连贯、永不空场）
    if (this.elapsed >= this.plan.impactDelaySec + 0.08) {
      this.drawLingeringAftermath(ctx, w, h);
    }

    // 2) 弹道（严格使用真实壁钟 age = elapsed - delay，低帧率下绝不堆积历史帧！）
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i]!;
      const age = this.elapsed - pr.delay;
      if (age < 0) continue;
      const t = age / pr.life;
      if (t >= 1) {
        this.projectiles.splice(i, 1);
        continue;
      }
      const x = pr.sx + (pr.ex - pr.sx) * t;
      const y = pr.sy + (pr.ey - pr.sy) * t - 4 * pr.arcH * t * (1 - t);
      const prevT = Math.max(0, t - 0.12);
      const px = pr.sx + (pr.ex - pr.sx) * prevT;
      const py = pr.sy + (pr.ey - pr.sy) * prevT - 4 * pr.arcH * prevT * (1 - prevT);
      const angle = Math.atan2(y - py, x - px);

      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.fillStyle = '#3A2A1E';
      ctx.beginPath();
      ctx.roundRect(-pr.length - 2, -pr.width * 0.65 - 1.5, pr.length + 6, pr.width * 1.3 + 3, pr.width);
      ctx.fill();
      ctx.fillStyle = pr.color;
      ctx.beginPath();
      ctx.roundRect(-pr.length, -pr.width * 0.55, pr.length + 3, pr.width * 1.1, pr.width * 0.6);
      ctx.fill();
      ctx.fillStyle = pr.coreColor;
      ctx.beginPath();
      ctx.roundRect(-pr.length * 0.45, -pr.width * 0.3, pr.length * 0.52, pr.width * 0.6, pr.width * 0.4);
      ctx.fill();
      ctx.restore();
    }

    // 3) 漫画感多层纸艺爆炸云与星芒（按真实壁钟 age 精准起止，不与其它幕次堆积重叠）
    for (let i = this.explosions.length - 1; i >= 0; i--) {
      const ex = this.explosions[i]!;
      const age = this.elapsed - ex.delay;
      if (age < 0) continue;
      const t = age / ex.life;
      if (t >= 1) {
        this.explosions.splice(i, 1);
        continue;
      }
      const pop = t < 0.25 ? t / 0.25 : 1 - (t - 0.25) * 0.28;
      const r = Math.max(4, ex.maxR * pop);
      const alpha = t > 0.55 ? Math.max(0, 1 - (t - 0.55) / 0.45) : 1;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(ex.x, ex.y);
      ctx.rotate(t * 0.45);
      if (ex.spiky) {
        this.drawSpikyStar(ctx, 10, r, r * 0.56, ex.colorOuter, '#3A2A1E', 2.4);
        this.drawSpikyStar(ctx, 8, r * 0.62, r * 0.34, ex.colorInner, '#3A2A1E', 1.5);
      } else {
        this.drawPaperCloud(ctx, r, ex.colorOuter, ex.colorInner);
      }
      ctx.restore();
    }

    // 4) 彩纸屑、烟团、弹壳与火花（严格按真实壁钟时间积分）
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i]!;
      const age = this.elapsed - pt.delay;
      if (age < 0) continue;
      const t = age / pt.life;
      if (t >= 1) {
        this.particles.splice(i, 1);
        continue;
      }
      const px = pt.x + pt.vx * age;
      const py = pt.y + pt.vy * age + 0.5 * pt.gravity * age * age;
      const rot = pt.rot + pt.vrot * age;

      const alpha = pt.kind === 'smoke' ? (1 - t) * 0.68 : t > 0.65 ? (1 - t) / 0.35 : 1;
      ctx.save();
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.translate(px, py);
      ctx.rotate(rot);
      if (pt.kind === 'smoke') {
        const sc = 0.72 + t * 1.05;
        ctx.fillStyle = pt.color;
        ctx.strokeStyle = 'rgba(58, 42, 30, 0.32)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(0, 0, pt.w * 0.5 * sc, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (pt.kind === 'spark') {
        const sr = Math.max(7, pt.w * 0.95);
        ctx.fillStyle = '#FFE37A';
        ctx.strokeStyle = '#3A2A1E';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(0, -sr);
        ctx.lineTo(sr * 0.34, -sr * 0.34);
        ctx.lineTo(sr, 0);
        ctx.lineTo(sr * 0.34, sr * 0.34);
        ctx.lineTo(0, sr);
        ctx.lineTo(-sr * 0.34, sr * 0.34);
        ctx.lineTo(-sr, 0);
        ctx.lineTo(-sr * 0.34, -sr * 0.34);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.fillStyle = pt.color;
        ctx.strokeStyle = '#3A2A1E';
        ctx.lineWidth = 1.2;
        ctx.fillRect(-pt.w * 0.5, -pt.h * 0.5, pt.w, pt.h);
        ctx.strokeRect(-pt.w * 0.5, -pt.h * 0.5, pt.w, pt.h);
      }
      ctx.restore();
    }

    // 5) 命中瞬间暖白高光顿帧闪屏
    for (let i = this.flashes.length - 1; i >= 0; i--) {
      const fl = this.flashes[i]!;
      const age = this.elapsed - fl.delay;
      if (age < 0) continue;
      const t = age / fl.life;
      if (t >= 1) {
        this.flashes.splice(i, 1);
        continue;
      }
      const a = fl.alpha * (1 - t);
      ctx.save();
      ctx.fillStyle = `rgba(255, 248, 228, ${a.toFixed(3)})`;
      if (fl.side === 'right') {
        ctx.fillRect(w * 0.5, 0, w * 0.5, h);
      } else if (fl.side === 'left') {
        ctx.fillRect(0, 0, w * 0.5, h);
      } else {
        ctx.fillRect(0, 0, w, h);
      }
      ctx.restore();
    }
  }

  private drawLingeringAftermath(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    const tSince = Math.max(0, this.elapsed - this.plan.impactDelaySec);
    const pal = FACTION_CONFETTI_COLORS[this.plan.defenderFaction];
    const smokeColors = ['#7A6E64', '#ACA193', '#DFD4BF'];

    // 6 朵柔和升腾的纸艺战场残烟（分布于右侧残骸上方，不遮挡单位主体）
    for (let i = 0; i < 6; i++) {
      const period = 1.65 + (i % 3) * 0.25;
      const u = ((tSince + i * 0.31) % period) / period;
      const baseX = w * (0.58 + (i % 3) * 0.095 + (i >= 3 ? 0.04 : 0));
      const baseY = h * (0.66 + (i % 2) * 0.08);
      const sx = baseX + Math.sin(u * Math.PI * 2 + i) * 12;
      const sy = baseY - u * (h * 0.26);
      const r = 10 + u * 16;
      const alpha = Math.sin(u * Math.PI) * 0.62;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = smokeColors[i % smokeColors.length]!;
      ctx.strokeStyle = 'rgba(58, 42, 30, 0.34)';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // 10 片缓慢飘落的受击阵营彩纸屑
    for (let c = 0; c < 10; c++) {
      const period = 1.9 + (c % 4) * 0.22;
      const u = ((tSince + c * 0.23) % period) / period;
      const cx = w * (0.56 + ((c * 31) % 30) * 0.01) + Math.sin(u * Math.PI * 3 + c) * 16;
      const cy = h * (0.34 + (c % 3) * 0.07) + u * (h * 0.40);
      const alpha = u < 0.15 ? u / 0.15 : u > 0.78 ? (1 - u) / 0.22 : 0.94;
      ctx.save();
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.translate(cx, cy);
      ctx.rotate(tSince * (2.6 + (c % 3)) + c * 0.9);
      ctx.fillStyle = pal[c % pal.length]!;
      ctx.strokeStyle = '#3A2A1E';
      ctx.lineWidth = 1.1;
      const pw = 8 + (c % 3) * 2;
      const ph = 5 + (c % 2) * 2;
      ctx.fillRect(-pw * 0.5, -ph * 0.5, pw, ph);
      ctx.strokeRect(-pw * 0.5, -ph * 0.5, pw, ph);
      ctx.restore();
    }

    // 5 颗闪烁跃动的暖金四角星芒余烬
    for (let s = 0; s < 5; s++) {
      const period = 1.25 + (s % 3) * 0.2;
      const u = ((tSince + s * 0.27) % period) / period;
      const sx = w * (0.59 + ((s * 43) % 24) * 0.01) + Math.cos(u * Math.PI * 2 + s) * 10;
      const sy = h * (0.64 + (s % 2) * 0.09) - u * (h * 0.20);
      const pulse = Math.sin(u * Math.PI);
      const sr = 6.5 + pulse * 4.5;
      ctx.save();
      ctx.globalAlpha = Math.max(0, pulse * 0.95);
      ctx.translate(sx, sy);
      ctx.rotate(u * 1.4 + s);
      ctx.fillStyle = '#FFE275';
      ctx.strokeStyle = '#3A2A1E';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(0, -sr);
      ctx.lineTo(sr * 0.34, -sr * 0.34);
      ctx.lineTo(sr, 0);
      ctx.lineTo(sr * 0.34, sr * 0.34);
      ctx.lineTo(0, sr);
      ctx.lineTo(-sr * 0.34, sr * 0.34);
      ctx.lineTo(-sr, 0);
      ctx.lineTo(-sr * 0.34, -sr * 0.34);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawSpikyStar(
    ctx: CanvasRenderingContext2D,
    points: number,
    outerR: number,
    innerR: number,
    fill: string,
    stroke: string,
    lineWidth: number
  ): void {
    ctx.beginPath();
    for (let i = 0; i < points * 2; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const ang = (i * Math.PI) / points;
      const x = Math.cos(ang) * r;
      const y = Math.sin(ang) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }

  private drawPaperCloud(
    ctx: CanvasRenderingContext2D,
    r: number,
    outer: string,
    inner: string
  ): void {
    const lobes = 6;
    ctx.fillStyle = outer;
    ctx.strokeStyle = '#3A2A1E';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    for (let i = 0; i < lobes; i++) {
      const ang = (i / lobes) * Math.PI * 2;
      const lx = Math.cos(ang) * r * 0.42;
      const ly = Math.sin(ang) * r * 0.36;
      ctx.moveTo(lx + r * 0.48, ly);
      ctx.arc(lx, ly, r * 0.48, 0, Math.PI * 2);
    }
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = inner;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.46, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawWeatherLayer(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    const weather = this.plan.weather;
    if (weather === 'clear') return;
    ctx.save();
    if (weather === 'acid_rain' || weather === 'thunderstorm') {
      ctx.strokeStyle = weather === 'acid_rain' ? 'rgba(166, 214, 142, 0.45)' : 'rgba(220, 232, 248, 0.46)';
      ctx.lineWidth = 1.6;
      for (let i = 0; i < 38; i++) {
        const rx = ((i * 89 + this.elapsed * 240) % (w + 120)) - 60;
        const ry = ((i * 53 + this.elapsed * 540) % (h + 60)) - 30;
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 10, ry + 26);
        ctx.stroke();
      }
    } else if (weather === 'blizzard') {
      ctx.fillStyle = 'rgba(250, 248, 242, 0.78)';
      for (let i = 0; i < 42; i++) {
        const sx = ((i * 73 + this.elapsed * 115) % (w + 40)) - 20;
        const sy = ((i * 47 + this.elapsed * 135) % (h + 40)) - 20;
        ctx.beginPath();
        ctx.arc(sx, sy, 2.2 + (i % 3), 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (weather === 'sandstorm' || weather === 'smog') {
      ctx.fillStyle = weather === 'sandstorm' ? 'rgba(222, 182, 114, 0.34)' : 'rgba(120, 112, 108, 0.30)';
      for (let i = 0; i < 24; i++) {
        const gx = ((i * 113 + this.elapsed * 260) % (w + 180)) - 90;
        const gy = (i * 39) % h;
        ctx.fillRect(gx, gy, 54 + (i % 4) * 18, 3);
      }
    }
    ctx.restore();
  }
}
