import { getHexNeighbors } from '../core';
import type { Coord } from '../core/types';
import type { LocaleId } from '../i18n/types';
import { hexToWorld } from '../render/hexGeometry';

export type InputDeviceGlyph = 'kbm' | 'xbox' | 'playstation' | 'steamdeck' | 'touch';

export type GamepadButtonAction =
  | 'confirm'
  | 'cancel'
  | 'codex'
  | 'danger_zone'
  | 'cycle_prev'
  | 'cycle_next'
  | 'peek_left'
  | 'peek_right'
  | 'undo'
  | 'pause';

export type RumblePreset = 'tap' | 'hit' | 'stamp' | 'power';

export interface GlyphPrompts {
  readonly confirm: string;
  readonly cancel: string;
  readonly nextReady: string;
  readonly dangerZone: string;
  readonly codex: string;
  readonly menu: string;
  readonly peek: string;
  readonly deviceLabel: string;
}

export interface GamepadCallbacks {
  readonly onStepHex: (dirX: number, dirY: number) => void;
  readonly onAction: (action: GamepadButtonAction) => void;
  readonly onRightStickPan?: (dxPx: number, dyPx: number) => void;
  readonly onGlyphChange?: (glyph: InputDeviceGlyph) => void;
}

const STICK_DEADZONE = 0.28;
const RIGHT_STICK_DEADZONE = 0.24;
const REPEAT_INITIAL_MS = 250;
const REPEAT_INTERVAL_MS = 120;

/**
 * 依据标准 W3C Gamepad.id 字符串识别手柄图标风格（Steam Deck / PlayStation / Xbox）。
 */
export function detectGamepadGlyph(gamepadId: string): 'xbox' | 'playstation' | 'steamdeck' {
  const low = gamepadId.toLowerCase();
  if (
    low.includes('steam') ||
    low.includes('valve') ||
    low.includes('neptune') ||
    low.includes('28de')
  ) {
    return 'steamdeck';
  }
  if (
    low.includes('playstation') ||
    low.includes('dualshock') ||
    low.includes('dualsense') ||
    low.includes('sony') ||
    low.includes('054c')
  ) {
    return 'playstation';
  }
  return 'xbox';
}

/**
 * 返回指定输入设备的动态按键提示（支持键鼠 / Xbox / PlayStation / Steam Deck / 触屏）。
 */
export function getGlyphPromptMap(glyph: InputDeviceGlyph, locale: LocaleId): GlyphPrompts {
  const isEn = locale === 'en-US';
  if (glyph === 'playstation') {
    return {
      confirm: '✕',
      cancel: '○',
      nextReady: 'L1/R1',
      dangerZone: '△',
      codex: '□',
      menu: 'Options',
      peek: 'L2/R2',
      deviceLabel: 'DualSense'
    };
  }
  if (glyph === 'steamdeck') {
    return {
      confirm: 'A',
      cancel: 'B',
      nextReady: 'L1/R1',
      dangerZone: 'Y',
      codex: 'X',
      menu: '☰',
      peek: 'L2/R2',
      deviceLabel: 'Steam Deck'
    };
  }
  if (glyph === 'xbox') {
    return {
      confirm: 'A',
      cancel: 'B',
      nextReady: 'LB/RB',
      dangerZone: 'Y',
      codex: 'X',
      menu: '☰',
      peek: 'LT/RT',
      deviceLabel: isEn ? 'Gamepad' : '手柄'
    };
  }
  if (glyph === 'touch') {
    return {
      confirm: isEn ? 'Tap' : '点选',
      cancel: isEn ? 'Back' : '返回',
      nextReady: isEn ? 'Next' : '下一单位',
      dangerZone: isEn ? 'Threat' : '威胁',
      codex: isEn ? 'Codex' : '速查',
      menu: isEn ? 'Menu' : '菜单',
      peek: 'Q/E',
      deviceLabel: isEn ? 'Touch' : '触屏'
    };
  }
  return {
    confirm: isEn ? 'Click' : '左键',
    cancel: 'Esc',
    nextReady: 'Tab',
    dangerZone: 'T',
    codex: 'H',
    menu: '⚙',
    peek: 'Q/E',
    deviceLabel: isEn ? 'KB+M' : '键鼠'
  };
}

/**
 * 尖顶六角 6 向磁吸寻格：将摇杆/十字键二维屏幕向量 `(dirX, dirY)`（+X 右，+Y 下）
 * 投影到当前格 6 个真实尖顶六角邻格的地面方向上，考虑视角偏航角 `yawDeg`，返回最贴合的合法邻格。
 */
export function snapHexNeighborByVector(
  current: Coord,
  dirX: number,
  dirY: number,
  width: number,
  height: number,
  yawDeg = 0
): Coord | null {
  const mag = Math.hypot(dirX, dirY);
  if (mag < STICK_DEADZONE) {
    return null;
  }
  // 将屏幕向量按镜头偏航反旋回棋盘世界 XZ 平面
  const yawRad = (yawDeg * Math.PI) / 180;
  const cosY = Math.cos(yawRad);
  const sinY = Math.sin(yawRad);
  const wx = (dirX * cosY - dirY * sinY) / mag;
  const wz = (dirX * sinY + dirY * cosY) / mag;

  const origin = hexToWorld(current.x, current.y, width, height);
  const neighbors = getHexNeighbors(current, width, height);
  let bestCoord: Coord | null = null;
  let bestDot = 0.25;

  for (const nb of neighbors) {
    const p = hexToWorld(nb.x, nb.y, width, height);
    const vx = p.wx - origin.wx;
    const vz = p.wz - origin.wz;
    const len = Math.hypot(vx, vz);
    if (len < 1e-5) continue;
    const dot = (vx * wx + vz * wz) / len;
    if (dot > bestDot) {
      bestDot = dot;
      bestCoord = nb;
    }
  }
  return bestCoord;
}

const STANDARD_BUTTON_MAP: ReadonlyArray<readonly [number, GamepadButtonAction]> = [
  [0, 'confirm'],
  [1, 'cancel'],
  [2, 'codex'],
  [3, 'danger_zone'],
  [4, 'cycle_prev'],
  [5, 'cycle_next'],
  [6, 'peek_left'],
  [7, 'peek_right'],
  [8, 'undo'],
  [9, 'pause']
];

const RUMBLE_PRESETS: Readonly<
  Record<RumblePreset, { readonly duration: number; readonly weak: number; readonly strong: number }>
> = {
  tap: { duration: 35, weak: 0.14, strong: 0.04 },
  hit: { duration: 110, weak: 0.42, strong: 0.34 },
  stamp: { duration: 145, weak: 0.35, strong: 0.55 },
  power: { duration: 240, weak: 0.65, strong: 0.72 }
};

/**
 * 原生 W3C Gamepad API 轮询控制器（含 Steam Deck / Xbox / PlayStation 图标自动切换、死区防抖、六角磁吸步进与震动反馈）。
 */
export class GamepadController {
  private readonly callbacks: GamepadCallbacks;
  private rafId: number | null = null;
  private prevPressed = new Map<number, boolean>();
  private lastDirActive = false;
  private nextRepeatAtMs = 0;
  private activeGlyph: InputDeviceGlyph = 'kbm';
  private lastActiveGamepadIndex: number | null = null;

  constructor(callbacks: GamepadCallbacks) {
    this.callbacks = callbacks;
  }

  public getActiveGlyph(): InputDeviceGlyph {
    return this.activeGlyph;
  }

  public setActiveGlyph(next: InputDeviceGlyph): void {
    if (this.activeGlyph !== next) {
      this.activeGlyph = next;
      this.callbacks.onGlyphChange?.(next);
    }
  }

  public start(): void {
    if (this.rafId !== null || typeof window === 'undefined' || typeof navigator === 'undefined') {
      return;
    }
    const onConnected = (ev: GamepadEvent): void => {
      this.lastActiveGamepadIndex = ev.gamepad.index;
      this.setActiveGlyph(detectGamepadGlyph(ev.gamepad.id));
    };
    window.addEventListener('gamepadconnected', onConnected);
    this.cleanupConnect = () => window.removeEventListener('gamepadconnected', onConnected);

    const tick = (now: number): void => {
      this.pollOnce(now);
      this.rafId = window.requestAnimationFrame(tick);
    };
    this.rafId = window.requestAnimationFrame(tick);
  }

  private cleanupConnect: (() => void) | null = null;

  public stop(): void {
    if (this.rafId !== null && typeof window !== 'undefined') {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.cleanupConnect?.();
    this.cleanupConnect = null;
    this.prevPressed.clear();
  }

  public rumble(preset: RumblePreset): void {
    if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') {
      return;
    }
    try {
      const pads = navigator.getGamepads();
      const gp =
        (this.lastActiveGamepadIndex !== null ? pads[this.lastActiveGamepadIndex] : null) ??
        Array.from(pads).find((p) => p !== null);
      const actuator = (
        gp as
          | (Gamepad & {
              vibrationActuator?: {
                playEffect?: (
                  type: string,
                  params: { duration: number; weakMagnitude: number; strongMagnitude: number }
                ) => Promise<void>;
              };
            })
          | null
          | undefined
      )?.vibrationActuator;
      if (actuator?.playEffect) {
        const cfg = RUMBLE_PRESETS[preset];
        void actuator.playEffect('dual-rumble', {
          duration: cfg.duration,
          weakMagnitude: cfg.weak,
          strongMagnitude: cfg.strong
        });
      }
    } catch {
      // 忽略不支持震动的浏览器或外设
    }
  }

  public pollOnce(nowMs: number, injectedPads?: readonly (Gamepad | null)[]): void {
    const pads =
      injectedPads ??
      (typeof navigator !== 'undefined' && typeof navigator.getGamepads === 'function'
        ? navigator.getGamepads()
        : []);
    let gp: Gamepad | null = null;
    if (this.lastActiveGamepadIndex !== null && pads[this.lastActiveGamepadIndex]) {
      gp = pads[this.lastActiveGamepadIndex] ?? null;
    }
    if (!gp) {
      for (let i = 0; i < pads.length; i++) {
        if (pads[i]) {
          gp = pads[i]!;
          break;
        }
      }
    }
    if (!gp) return;

    const buttons = gp.buttons ?? [];
    const axes = gp.axes ?? [];
    let anyInput = false;

    for (const [btnIdx, action] of STANDARD_BUTTON_MAP) {
      const b = buttons[btnIdx];
      const pressed = Boolean(b && (b.pressed || b.value > 0.5));
      const wasPressed = this.prevPressed.get(btnIdx) ?? false;
      this.prevPressed.set(btnIdx, pressed);
      if (pressed && !wasPressed) {
        anyInput = true;
        this.callbacks.onAction(action);
      }
    }

    // D-pad (12=Up, 13=Down, 14=Left, 15=Right) merged with Left Stick (axes[0], axes[1])
    let dx = axes[0] ?? 0;
    let dy = axes[1] ?? 0;
    if (Math.hypot(dx, dy) < STICK_DEADZONE) {
      dx = 0;
      dy = 0;
    }
    if (buttons[12]?.pressed) dy = -1;
    if (buttons[13]?.pressed) dy = 1;
    if (buttons[14]?.pressed) dx = -1;
    if (buttons[15]?.pressed) dx = 1;

    const dirActive = Math.hypot(dx, dy) >= STICK_DEADZONE;
    if (dirActive) {
      anyInput = true;
      if (!this.lastDirActive) {
        this.callbacks.onStepHex(dx, dy);
        this.nextRepeatAtMs = nowMs + REPEAT_INITIAL_MS;
      } else if (nowMs >= this.nextRepeatAtMs) {
        this.callbacks.onStepHex(dx, dy);
        this.nextRepeatAtMs = nowMs + REPEAT_INTERVAL_MS;
      }
    }
    this.lastDirActive = dirActive;

    // Right Stick smooth camera pan (axes[2], axes[3])
    const rx = axes[2] ?? 0;
    const ry = axes[3] ?? 0;
    if (Math.hypot(rx, ry) >= RIGHT_STICK_DEADZONE) {
      anyInput = true;
      this.callbacks.onRightStickPan?.(-rx * 14, -ry * 14);
    }

    if (anyInput) {
      this.lastActiveGamepadIndex = gp.index;
      this.setActiveGlyph(detectGamepadGlyph(gp.id));
    }
  }
}
