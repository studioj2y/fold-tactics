import { animate, createTimeline, spring, stagger, svg } from 'animejs';

export interface MotionHandle {
  cancel(): void;
}

const NOOP_HANDLE: MotionHandle = {
  cancel: () => undefined
};

export function isReducedMotionPreferred(): boolean {
  if (typeof window === 'undefined') {
    return true;
  }
  try {
    return Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  } catch {
    return false;
  }
}

function queryElements(root: HTMLElement | null, selector: string): HTMLElement[] {
  if (!root) {
    return [];
  }
  return Array.from(root.querySelectorAll<HTMLElement>(selector));
}

function querySvgPaths(root: HTMLElement | null, selector: string): SVGGeometryElement[] {
  if (!root) {
    return [];
  }
  return Array.from(root.querySelectorAll<SVGGeometryElement>(selector));
}

function safeCancel(items: Array<{ pause?: () => unknown; cancel?: () => unknown }>): MotionHandle {
  return {
    cancel: () => {
      for (const item of items) {
        try {
          if (typeof item.cancel === 'function') {
            item.cancel();
          } else if (typeof item.pause === 'function') {
            item.pause();
          }
        } catch {
          // 忽略卸载竞态
        }
      }
    }
  };
}

/**
 * 2.5D 大画面战斗剧场入场时间轴：
 * 立体书弹簧展开 + 抬头栏轻落 + VS 印章回弹 + 编队纸模立牌阶梯弹立。
 */
export function runBattleTheaterIntroTimeline(root: HTMLElement | null): MotionHandle {
  if (!root || isReducedMotionPreferred()) {
    return NOOP_HANDLE;
  }
  const book = root.querySelector<HTMLElement>('.battle-theater-book');
  const headers = queryElements(root, '.battle-theater-hud-side');
  const vsBadge = root.querySelector<HTMLElement>('.battle-theater-vs-badge');
  const units = queryElements(root, '.battle-theater-unit-img');

  const tl = createTimeline({
    defaults: { ease: 'out(3)', duration: 360 }
  });

  if (book) {
    tl.add(
      book,
      {
        scale: [0.94, 1],
        y: [16, 0],
        ease: spring({ bounce: 0.24, duration: 420 })
      },
      0
    );
  }
  if (headers.length > 0) {
    tl.add(
      headers,
      {
        opacity: [0, 1],
        y: [-10, 0],
        delay: stagger(45),
        duration: 280
      },
      40
    );
  }
  if (vsBadge) {
    tl.add(
      vsBadge,
      {
        scale: [0.55, 1],
        rotate: [-14, 0],
        ease: spring({ bounce: 0.36, duration: 380 })
      },
      80
    );
  }
  if (units.length > 0) {
    tl.add(
      units,
      {
        y: [12, 0],
        scale: [0.92, 1],
        delay: stagger(26),
        ease: spring({ bounce: 0.26, duration: 340 })
      },
      60
    );
  }

  return safeCancel([tl]);
}

/**
 * 2.5D 大画面战斗剧场各节拍响应式微动效：
 * - 发言拍：漫画气泡弹簧弹出 + 底部当前节拍胶囊弹跳
 * - 受击拍：方向性书页钝挫震颤 + 伤害徽章/战果印章弹性砸落
 */
export function runBattleTheaterBeatCue(root: HTMLElement | null, stage: string): MotionHandle {
  if (!root || isReducedMotionPreferred()) {
    return NOOP_HANDLE;
  }
  const activeAnims: Array<{ pause?: () => unknown; cancel?: () => unknown }> = [];

  const activePill = root.querySelector<HTMLElement>('.battle-theater-beat-step.is-current');
  if (activePill) {
    activeAnims.push(
      animate(activePill, {
        scale: [0.9, 1.07, 1],
        ease: spring({ bounce: 0.34, duration: 320 })
      })
    );
  }

  if (
    stage === 'atk_callout' ||
    stage === 'def_react' ||
    stage === 'def_counter_callout' ||
    stage === 'atk_react'
  ) {
    const bubbles = queryElements(root, '.battle-theater-speech');
    if (bubbles.length > 0) {
      activeAnims.push(
        animate(bubbles, {
          scale: [0.84, 1],
          y: [10, 0],
          opacity: [0.15, 1],
          ease: spring({ bounce: 0.36, duration: 360 })
        })
      );
    }
  }

  if (stage === 'def_hit' || stage === 'atk_hit') {
    const dir = stage === 'def_hit' ? 1 : -1;
    const book = root.querySelector<HTMLElement>('.battle-theater-book');
    if (book) {
      activeAnims.push(
        animate(book, {
          x: [0, dir * 9, dir * -6, dir * 3, dir * -1.5, 0],
          rotate: [0, dir * 0.55, dir * -0.4, dir * 0.2, 0],
          duration: 300,
          ease: 'out(3)'
        })
      );
    }
    const callouts = queryElements(root, '.battle-theater-dmg-callout');
    if (callouts.length > 0) {
      activeAnims.push(
        animate(callouts, {
          scale: [0.48, 1.16, 1],
          rotate: [-7 * dir, 2.5 * dir, 0],
          ease: spring({ bounce: 0.42, duration: 400 })
        })
      );
    }
    const stamp = root.querySelector<HTMLElement>('.battle-theater-stamp');
    if (stamp && stage === 'def_hit') {
      activeAnims.push(
        animate(stamp, {
          scale: [1.8, 0.92, 1],
          rotate: [-18, 3, -5],
          ease: spring({ bounce: 0.32, duration: 380 })
        })
      );
    }
  }

  return safeCancel(activeAnims);
}

/**
 * CO 必杀 / 超必杀 / Tag Cut-In 统一时间轴：
 * 斜切缎带展开 + 破框立绘弹簧撞入 + SVG 墨迹飞白描边 + 技能标题阶梯落位。
 */
export function runPowerCutInTimeline(root: HTMLElement | null): MotionHandle {
  if (!root || isReducedMotionPreferred()) {
    return NOOP_HANDLE;
  }
  const strip = root.querySelector<HTMLElement>('.cutin-strip');
  const primaryPanel = root.querySelector<HTMLElement>('.cutin-panel.is-primary');
  const secondPanel = root.querySelector<HTMLElement>('.cutin-panel.is-second');
  const copyRows = queryElements(
    root,
    '.cutin-kicker-row, .cutin-co-line, .cutin-power-name, .cutin-tagline, .cutin-seven-chip'
  );
  const slashPaths = querySvgPaths(root, '.cutin-ink-slash-path');

  const tl = createTimeline({
    defaults: { ease: 'out(3)', duration: 380 }
  });

  if (strip) {
    tl.add(
      strip,
      {
        scaleY: [0.84, 1],
        ease: spring({ bounce: 0.22, duration: 240 })
      },
      0
    );
  }
  if (primaryPanel) {
    tl.add(
      primaryPanel,
      {
        x: [-34, 0],
        scale: [0.94, 1],
        ease: spring({ bounce: 0.26, duration: 260 })
      },
      0
    );
  }
  if (secondPanel) {
    tl.add(
      secondPanel,
      {
        x: [34, 0],
        scale: [0.94, 1],
        ease: spring({ bounce: 0.26, duration: 260 })
      },
      15
    );
  }
  if (slashPaths.length > 0) {
    try {
      const drawables = svg.createDrawable(slashPaths);
      tl.add(
        drawables,
        {
          draw: ['0 0', '0 1'],
          duration: 300,
          delay: stagger(40),
          ease: 'out(3)'
        },
        20
      );
    } catch {
      // jsdom 等无 SVG getTotalLength 环境自动降级跳过
    }
  }
  if (copyRows.length > 0) {
    tl.add(
      copyRows,
      {
        x: [14, 0],
        delay: stagger(28),
        ease: spring({ bounce: 0.2, duration: 240 })
      },
      30
    );
  }

  return safeCancel([tl]);
}

/**
 * 全屏回合转换 / 作战打响折页横幅时间轴：
 * 纸带舒展 + 指挥官徽章弹簧弹入 + SVG 墨线双边描边。
 */
export function runTurnBannerTimeline(root: HTMLElement | null): MotionHandle {
  if (!root || isReducedMotionPreferred()) {
    return NOOP_HANDLE;
  }
  const ribbon = root.querySelector<HTMLElement>('.turn-fullscreen-ribbon');
  const card = root.querySelector<HTMLElement>('.turn-transition-card');
  const medallion = root.querySelector<HTMLElement>('.turn-co-medallion');
  const copyItems = queryElements(root, '.turn-eyebrow, .turn-headline-row');
  const flourishPaths = querySvgPaths(root, '.turn-ink-flourish-path');

  const tl = createTimeline({
    defaults: { ease: 'out(3)', duration: 340 }
  });

  if (ribbon) {
    tl.add(ribbon, { scaleY: [0.55, 1], duration: 200 }, 0);
  }
  if (card) {
    tl.add(
      card,
      {
        scale: [0.92, 1],
        y: [10, 0],
        ease: spring({ bounce: 0.26, duration: 280 })
      },
      0
    );
  }
  if (medallion) {
    tl.add(
      medallion,
      {
        scale: [0.76, 1],
        rotate: [-10, 0],
        ease: spring({ bounce: 0.34, duration: 300 })
      },
      25
    );
  }
  if (copyItems.length > 0) {
    tl.add(
      copyItems,
      {
        x: [10, 0],
        delay: stagger(35),
        duration: 220
      },
      35
    );
  }
  if (flourishPaths.length > 0) {
    try {
      const drawables = svg.createDrawable(flourishPaths);
      tl.add(
        drawables,
        {
          draw: ['0 0', '0 1'],
          duration: 320,
          ease: 'out(3)'
        },
        45
      );
    } catch {
      // jsdom 降级跳过
    }
  }

  return safeCancel([tl]);
}

/**
 * 终局「战斗胜利 / 失败」火漆印章砸落时间轴。
 */
export function runEndgameBannerTimeline(root: HTMLElement | null): MotionHandle {
  if (!root || isReducedMotionPreferred()) {
    return NOOP_HANDLE;
  }
  const ribbon = root.querySelector<HTMLElement>('.endgame-banner-ribbon');
  const seal = root.querySelector<HTMLElement>('.endgame-banner-seal');
  const ringPaths = querySvgPaths(root, '.endgame-seal-ring-path');
  const copyRows = queryElements(
    root,
    '.endgame-banner-eyebrow, .endgame-banner-title, .endgame-banner-sub, .endgame-banner-tip'
  );

  const tl = createTimeline({
    defaults: { ease: 'out(3)', duration: 380 }
  });

  if (ribbon) {
    tl.add(ribbon, { scaleX: [0.88, 1], duration: 220 }, 0);
  }
  if (seal) {
    tl.add(
      seal,
      {
        scale: [1.65, 0.94, 1],
        rotate: [-16, 4, 0],
        ease: spring({ bounce: 0.34, duration: 360 })
      },
      20
    );
  }
  if (ringPaths.length > 0) {
    try {
      const drawables = svg.createDrawable(ringPaths);
      tl.add(
        drawables,
        {
          draw: ['0 0', '0 1'],
          duration: 420,
          ease: 'out(3)'
        },
        60
      );
    } catch {
      // jsdom 降级跳过
    }
  }
  if (copyRows.length > 0) {
    tl.add(
      copyRows,
      {
        y: [10, 0],
        delay: stagger(36),
        duration: 220
      },
      55
    );
  }

  return safeCancel([tl]);
}

/**
 * 战后参战 CO 大立绘感言台出场时间轴。
 */
export function runEndgameSpeechTimeline(root: HTMLElement | null): MotionHandle {
  if (!root || isReducedMotionPreferred()) {
    return NOOP_HANDLE;
  }
  const portrait = root.querySelector<HTMLElement>('.endgame-speech-portrait-wrap');
  const card = root.querySelector<HTMLElement>('.endgame-speech-card');
  const buttons = queryElements(root, '.endgame-speech-actions button');

  const tl = createTimeline({
    defaults: { ease: 'out(3)', duration: 380 }
  });

  if (portrait) {
    tl.add(
      portrait,
      {
        y: [34, 0],
        scale: [0.94, 1],
        opacity: [0, 1],
        ease: spring({ bounce: 0.25, duration: 480 })
      },
      0
    );
  }
  if (card) {
    tl.add(
      card,
      {
        x: [22, 0],
        opacity: [0, 1],
        ease: spring({ bounce: 0.22, duration: 420 })
      },
      70
    );
  }
  if (buttons.length > 0) {
    tl.add(
      buttons,
      {
        y: [10, 0],
        opacity: [0, 1],
        delay: stagger(42),
        duration: 240
      },
      190
    );
  }

  return safeCancel([tl]);
}
