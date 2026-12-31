import fs from 'node:fs';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { PNG } from 'pngjs';

declare global {
  interface Window {
    __IRONSTACK_FRAMES__?: number;
    __IRONSTACK_PROJECT__?: (gx: number, gy: number, yLayers?: number) => { x: number; y: number };
  }
}

const SCREENSHOT_DIR = path.resolve(process.cwd(), 'qa/screenshots');

interface ImageMetrics {
  readonly width: number;
  readonly height: number;
  readonly distinctColors: number;
  readonly nonBgRatio: number;
  readonly crimsonCount: number;
}

function analyzePng(buffer: Buffer): ImageMetrics {
  const png = PNG.sync.read(buffer);
  const { width, height, data } = png;
  const totalPixels = width * height;
  const colors = new Set<number>();
  let nonBgCount = 0;
  let crimsonCount = 0;

  // 纸艺工作室暖橡木底色 #E8DAC3 => (232, 218, 195)
  const bgR = 232;
  const bgG = 218;
  const bgB = 195;

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i] ?? 0;
    const g = data[i + 1] ?? 0;
    const b = data[i + 2] ?? 0;

    colors.add((r << 16) | (g << 8) | b);

    if (
      Math.abs(r - bgR) > 10 ||
      Math.abs(g - bgG) > 10 ||
      Math.abs(b - bgB) > 10
    ) {
      nonBgCount++;
    }

    // 绯红阵营陶土卡纸 (#C85652 / #9B3B37 / #B8342A)
    if (r > 155 && g < 115 && b < 110) {
      crimsonCount++;
    }
  }

  return {
    width,
    height,
    distinctColors: colors.size,
    nonBgRatio: nonBgCount / totalPixels,
    crimsonCount
  };
}

function trackPageErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (err) => {
    errors.push(`pageerror: ${err.message}`);
  });
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      errors.push(`console.error: ${msg.text()}`);
    }
  });
  return errors;
}

async function waitForFrames(page: Page, minFrames = 10, timeout = 45000): Promise<void> {
  await page.waitForFunction(
    (target) => (window.__IRONSTACK_FRAMES__ ?? 0) >= target,
    minFrames,
    { timeout }
  );
}

async function waitForMoreFrames(page: Page, deltaFrames = 12, timeout = 45000): Promise<void> {
  const cur = await page.evaluate(() => window.__IRONSTACK_FRAMES__ ?? 0);
  await waitForFrames(page, cur + deltaFrames, timeout);
}

async function collectButtonOverflows(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const issues: string[] = [];
    for (const el of document.querySelectorAll('button.touch-btn')) {
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue;
      const style = window.getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden') continue;
      if (el.scrollWidth - el.clientWidth > 2) {
        issues.push(`H(${el.textContent?.trim()}:${el.scrollWidth}>${el.clientWidth})`);
      }
      if (el.scrollHeight - el.clientHeight > 2) {
        issues.push(`V(${el.textContent?.trim()}:${el.scrollHeight}>${el.clientHeight})`);
      }
    }
    return issues;
  });
}

async function projectTile(page: Page, gx: number, gy: number, yLayers = 4): Promise<{ x: number; y: number }> {
  return page.evaluate(
    ([tx, ty, yl]) => window.__IRONSTACK_PROJECT__?.(tx, ty, yl) ?? { x: 0, y: 0 },
    [gx, gy, yLayers] as const
  );
}

async function dismissTurnBannerIfVisible(page: Page): Promise<void> {
  const backdrop = page.getByTestId('turn-pause-backdrop');
  if (await backdrop.isVisible().catch(() => false)) {
    await page.evaluate(() => {
      document.querySelector<HTMLElement>('[data-testid="turn-pause-backdrop"]')?.click();
    });
    await expect(backdrop).toBeHidden();
  }
}

test.describe('Foldout Tactics Pop-Up Diorama Visual QA & M1 E2E', () => {
  test.beforeAll(() => {
    fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
  });

  test.beforeEach(() => {
    // Headless SwiftShader 渲染全分辨率 Normal/Depth + GTAO + Outlines 耗时较长，放宽单测超时避免误超时
    test.setTimeout(240_000);
  });

  test('desktop-1280x720-diorama', async ({ page }) => {
    const errors = trackPageErrors(page);
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/?view=diorama');
    await waitForFrames(page, 10);

    await expect(page).toHaveTitle('折页战记 · Foldout Tactics');
    await expect(page.locator('.journal-strip')).toContainText('FOLDOUT');
    await expect(page.locator('.journal-strip')).toContainText('折页战记 · 纸艺立体书陈列');

    const filePath = path.join(SCREENSHOT_DIR, 'desktop-1280x720-diorama.png');
    const buffer = await page.screenshot({ path: filePath });
    const metrics = analyzePng(buffer);
    console.log('desktop-1280x720-diorama:', JSON.stringify(metrics));

    expect(errors).toEqual([]);
    expect(metrics.distinctColors).toBeGreaterThanOrEqual(48);
    expect(metrics.nonBgRatio).toBeGreaterThanOrEqual(0.15);
    expect(metrics.crimsonCount).toBeGreaterThanOrEqual(20);
  });

  test('desktop-1280x720-g0-3d-spike', async ({ page }) => {
    const errors = trackPageErrors(page);
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/?view=diorama&g0cam=1');
    await waitForFrames(page, 10);

    const filePath = path.join(SCREENSHOT_DIR, 'g0_3d_spike_cam.png');
    const buffer = await page.screenshot({ path: filePath });
    const metrics = analyzePng(buffer);
    console.log('g0_3d_spike_cam:', JSON.stringify(metrics));

    expect(errors).toEqual([]);
    expect(metrics.distinctColors).toBeGreaterThanOrEqual(48);
    expect(metrics.nonBgRatio).toBeGreaterThanOrEqual(0.15);
    expect(metrics.crimsonCount).toBeGreaterThanOrEqual(20);
  });

  test('desktop-1280x720-g2-hex-macro-3x-tanks', async ({ page }) => {
    const errors = trackPageErrors(page);
    await page.setViewportSize({ width: 1280, height: 720 });

    // 3x 近距微距特写 A：重坦/轻坦/步兵 + 3mm倒角砖缝 + 和纸移动片 + 3D路径箭
    await page.goto('/?view=diorama&zoom=3&panx=-1.65&panz=1.15');
    await waitForFrames(page, 8);
    const tanksBuf = await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'g2_hex_macro_3x_tanks.png')
    });
    const tanksMetrics = analyzePng(tanksBuf);
    console.log('g2_hex_macro_3x_tanks:', JSON.stringify(tanksMetrics));
    expect(tanksMetrics.distinctColors).toBeGreaterThanOrEqual(96);
    expect(tanksMetrics.crimsonCount).toBeGreaterThanOrEqual(40);

    // 验证 [微距镜头] 开关实时切换无报错
    const macroBtn = page.getByTestId('macro-post-btn');
    await expect(macroBtn).toBeVisible();
    await macroBtn.click();
    await page.waitForTimeout(120);
    await macroBtn.click();
    await page.waitForTimeout(120);

    expect(errors).toEqual([]);
  });

  test('desktop-1280x720-g2-hex-macro-3x-bridge', async ({ page }) => {
    const errors = trackPageErrors(page);
    await page.setViewportSize({ width: 1280, height: 720 });

    // 3x 近距微距特写 B：下沉水彩河床 + 3D 象牙拱桥 + 东岸火炮/防空/红虚线 ZOC
    await page.goto('/?view=diorama&zoom=3&panx=0.35&panz=0.35');
    await waitForFrames(page, 8, 30000);
    const bridgeBuf = await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'g2_hex_macro_3x_river_bridge.png')
    });
    const bridgeMetrics = analyzePng(bridgeBuf);
    console.log('g2_hex_macro_3x_river_bridge:', JSON.stringify(bridgeMetrics));
    expect(bridgeMetrics.distinctColors).toBeGreaterThanOrEqual(96);
    expect(bridgeMetrics.nonBgRatio).toBeGreaterThanOrEqual(0.4);

    expect(errors).toEqual([]);
  });

  test('desktop-1280x720-g2-hex-macro-3x-mountain-forest', async ({ page }) => {
    const errors = trackPageErrors(page);
    await page.setViewportSize({ width: 1280, height: 720 });

    // 3x 近距微距特写 C：蓝灰连绵群山 + 山地驻守步兵 + 4 格连片大型森林
    await page.goto('/?view=diorama&zoom=3&panx=-2.25&panz=-1.45');
    await waitForFrames(page, 6, 30000);
    const mtnBuf = await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'g2_hex_macro_3x_mountain_forest.png')
    });
    const mtnMetrics = analyzePng(mtnBuf);
    console.log('g2_hex_macro_3x_mountain_forest:', JSON.stringify(mtnMetrics));
    expect(mtnMetrics.distinctColors).toBeGreaterThanOrEqual(96);
    expect(mtnMetrics.nonBgRatio).toBeGreaterThanOrEqual(0.4);

    expect(errors).toEqual([]);
  });

  test('desktop-1280x720-peek-yaw8', async ({ page }) => {
    const errors = trackPageErrors(page);
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/?view=diorama');
    await waitForFrames(page, 10);

    await page.keyboard.press('e');
    await page.waitForTimeout(700);
    await expect(page.locator('.yaw-readout')).toHaveText('8°');

    const filePath = path.join(SCREENSHOT_DIR, 'desktop-1280x720-peek-yaw8.png');
    const buffer = await page.screenshot({ path: filePath });
    const metrics = analyzePng(buffer);
    console.log('desktop-1280x720-peek-yaw8:', JSON.stringify(metrics));

    expect(errors).toEqual([]);
    expect(metrics.distinctColors).toBeGreaterThanOrEqual(48);
    expect(metrics.nonBgRatio).toBeGreaterThanOrEqual(0.15);
    expect(metrics.crimsonCount).toBeGreaterThanOrEqual(20);
  });

  test('desktop-1280x720-pitch58', async ({ page }) => {
    const errors = trackPageErrors(page);
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/?view=diorama');
    await waitForFrames(page, 10);

    await page.keyboard.press('v');
    await page.waitForTimeout(700);
    await expect(page.getByRole('button', { name: '切换视角俯角' })).toContainText('58°');

    const filePath = path.join(SCREENSHOT_DIR, 'desktop-1280x720-pitch58.png');
    const buffer = await page.screenshot({ path: filePath });
    const metrics = analyzePng(buffer);
    console.log('desktop-1280x720-pitch58:', JSON.stringify(metrics));

    expect(errors).toEqual([]);
    expect(metrics.distinctColors).toBeGreaterThanOrEqual(48);
    expect(metrics.nonBgRatio).toBeGreaterThanOrEqual(0.15);
    expect(metrics.crimsonCount).toBeGreaterThanOrEqual(20);
  });

  test('mobile-landscape-844x390', async ({ page }) => {
    const errors = trackPageErrors(page);
    await page.setViewportSize({ width: 844, height: 390 });
    await page.goto('/?view=diorama');
    await waitForFrames(page, 10);

    await expect(page.locator('.portrait-guard')).toHaveCount(0);
    await expect(page.locator('.viewport-shell')).not.toHaveClass(/is-forced-landscape/);

    const filePath = path.join(SCREENSHOT_DIR, 'mobile-landscape-844x390.png');
    const buffer = await page.screenshot({ path: filePath });
    const metrics = analyzePng(buffer);
    console.log('mobile-landscape-844x390:', JSON.stringify(metrics));

    expect(errors).toEqual([]);
    expect(metrics.distinctColors).toBeGreaterThanOrEqual(48);
    expect(metrics.nonBgRatio).toBeGreaterThanOrEqual(0.15);
    expect(metrics.crimsonCount).toBeGreaterThanOrEqual(20);
  });

  test('mobile-portrait-390x844', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = trackPageErrors(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/?map=campaign_1_1&autostart=1&ai=1');
    await waitForFrames(page, 4, 45_000);
    if (await page.getByTestId('story-skip-btn').isVisible().catch(() => false)) {
      await page.getByTestId('story-skip-btn').click();
      await waitForFrames(page, 2, 30_000);
    }
    if (await page.getByTestId('tutorial-sticky').isVisible().catch(() => false)) {
      await page.getByTestId('dismiss-hint-btn').click();
    }

    await expect(page.locator('.portrait-guard')).toHaveCount(0);
    await expect(page.locator('.viewport-shell')).toHaveClass(/is-forced-landscape/);
    await expect(page.locator('.match-hud')).toBeVisible();

    const layoutMetrics = await page.evaluate(() => {
      const shell = document.querySelector('.viewport-shell') as HTMLElement | null;
      const canvas = document.querySelector('.stage-canvas') as HTMLCanvasElement | null;
      const shellRect = shell?.getBoundingClientRect();
      const overflows: string[] = [];
      for (const el of document.querySelectorAll('button, .hud-pill')) {
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;
        if (el.scrollWidth - el.clientWidth > 2) {
          overflows.push(`H(${el.textContent?.trim()}:${el.scrollWidth}>${el.clientWidth})`);
        }
      }
      return {
        shellClientW: shell?.clientWidth ?? 0,
        shellClientH: shell?.clientHeight ?? 0,
        canvasClientW: canvas?.clientWidth ?? 0,
        canvasClientH: canvas?.clientHeight ?? 0,
        shellRectW: Math.round(shellRect?.width ?? 0),
        shellRectH: Math.round(shellRect?.height ?? 0),
        transform: shell ? window.getComputedStyle(shell).transform : 'none',
        overflows
      };
    });
    expect(layoutMetrics.shellClientW).toBe(844);
    expect(layoutMetrics.shellClientH).toBe(390);
    expect(layoutMetrics.canvasClientW).toBe(844);
    expect(layoutMetrics.canvasClientH).toBe(390);
    expect(layoutMetrics.shellRectW).toBe(390);
    expect(layoutMetrics.shellRectH).toBe(844);
    expect(layoutMetrics.transform).not.toBe('none');
    expect(layoutMetrics.overflows).toEqual([]);

    const filePath = path.join(SCREENSHOT_DIR, 'mobile-portrait-390x844.png');
    await page.screenshot({ path: filePath });

    expect(errors).toEqual([]);
  });

  test('desktop-1280x720-catalog', async ({ page }) => {
    const errors = trackPageErrors(page);
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/?view=catalog');
    await waitForFrames(page, 10);

    const filePath = path.join(SCREENSHOT_DIR, 'desktop-1280x720-catalog.png');
    const buffer = await page.screenshot({ path: filePath });
    const metrics = analyzePng(buffer);
    console.log('desktop-1280x720-catalog:', JSON.stringify(metrics));

    expect(errors).toEqual([]);
    expect(metrics.distinctColors).toBeGreaterThanOrEqual(48);
    expect(metrics.nonBgRatio).toBeGreaterThanOrEqual(0.15);
    expect(metrics.crimsonCount).toBeGreaterThanOrEqual(20);
  });

  test('m1-skirmish-desktop-1280x720', async ({ page }) => {
    const errors = trackPageErrors(page);
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/?map=rivet_outpost&autostart=1');
    await waitForFrames(page, 10);

    await expect(page.getByTestId('funds-readout')).toHaveText('3,000G');

    // 选择 P0 LT (2,1) 并移动至 (5,1) 跨河铁桥待机，确认信息栏准确显示 轻型巡洋坦 + 控制区 ZOC 印章
    const ltPt = await projectTile(page, 2, 1, 6);
    await page.mouse.click(ltPt.x, ltPt.y);
    await waitForFrames(page, 14);
    await expect(page.getByTestId('info-card')).toContainText('轻型巡洋坦');
    await expect(page.getByTestId('zoc-badge')).toHaveText('控制区 ZOC');

    const destPt = await projectTile(page, 5, 1, 12);
    await page.mouse.click(destPt.x, destPt.y);
    await expect(page.getByTestId('action-menu')).toBeVisible();
    await page.getByTestId('action-wait-btn').click();
    await expect(page.getByTestId('action-menu')).toBeHidden();

    // 选择 P0 INF (1,3) 验证 无控制区 印章，并移动到中立城 (2,3) 弹出 [占领]/[待机] 菜单后截图
    const infPt = await projectTile(page, 1, 3, 5);
    await page.mouse.click(infPt.x, infPt.y);
    await expect(page.getByTestId('info-card')).toContainText('突击步兵');
    await expect(page.getByTestId('zoc-badge')).toHaveText('无控制区');

    const cityPt = await projectTile(page, 2, 3, 3);
    await page.mouse.click(cityPt.x, cityPt.y);
    await expect(page.getByTestId('action-menu')).toBeVisible();
    await page.waitForTimeout(200);
    await waitForFrames(page, 18);

    const shotPath = path.join(SCREENSHOT_DIR, 'm1-skirmish-desktop-1280x720.png');
    await page.screenshot({ path: shotPath });

    await page.locator('.action-btn.is-capture').click();
    await expect(page.getByTestId('action-menu')).toBeHidden();

    // 验证设定抽屉内 [微距镜头] 开关在实机对战中可用
    await page.getByTestId('settings-btn').click();
    const matchMacroBtn = page.getByTestId('match-macro-btn');
    await expect(matchMacroBtn).toBeVisible();
    await matchMacroBtn.click();
    await matchMacroBtn.click();
    await page.getByTestId('settings-btn').click();

    // 己方铸造厂 (1,1) 仍空置且资金 3,000G >= 1,000G：不会抢先自动结束，手动点一次需二次确认
    await page.waitForTimeout(600);
    await expect(page.getByTestId('funds-readout')).toHaveText('3,000G');
    await page.getByTestId('end-turn-btn').click();
    await expect(page.getByTestId('end-turn-btn')).toHaveText('确认结束?');

    // 点击己方空置铸造厂 (1,1) 打开征用单（含 2D 印刷缩略图）并生产 INF (-1,000G -> 2,000G)
    const factoryPt = await projectTile(page, 1, 1, 4);
    await page.mouse.click(factoryPt.x, factoryPt.y);
    await expect(page.getByTestId('build-modal')).toBeVisible();
    await expect(page.locator('.build-thumb').first()).toBeVisible();
    await page.getByTestId('build-unit-INF').click();
    await expect(page.getByTestId('funds-readout')).toHaveText('2,000G');

    // 本回合单位与生产建筑均已穷尽：~0.48s 后自动切换至 P1 蔚蓝同盟 4,000G
    await expect(page.getByTestId('funds-readout')).toHaveText('4,000G');

    expect(errors).toEqual([]);
  });

  test('m1-skirmish-mobile-844x390', async ({ page }) => {
    const errors = trackPageErrors(page);
    await page.setViewportSize({ width: 844, height: 390 });
    await page.goto('/?map=rivet_outpost&autostart=1');
    await waitForFrames(page, 10);

    // 验证顶栏与底角情报卡互不重叠、缩放/俯角按钮在 <960px 时收纳入抽屉、且卡片都在视口内
    await expect(page.locator('.match-top-right .desktop-only-tab')).toHaveCount(2);
    await expect(page.locator('.match-top-right .desktop-only-tab').first()).toBeHidden();

    const topLeft = await page.locator('.match-top-left').boundingBox();
    const topRight = await page.locator('.match-top-right').boundingBox();
    const infoCard = await page.getByTestId('info-card').boundingBox();
    expect(topLeft).not.toBeNull();
    expect(topRight).not.toBeNull();
    expect(infoCard).not.toBeNull();
    expect(topLeft!.x + topLeft!.width).toBeLessThan(topRight!.x);
    expect(infoCard!.y).toBeGreaterThan(topLeft!.y + topLeft!.height);
    expect(infoCard!.y + infoCard!.height).toBeLessThanOrEqual(390);

    // 记录 1× 全景下单格像素跨度，校验自动结束与战术自动推镜开关都在且不溢出 844×390
    const idleA = await projectTile(page, 1, 3, 2);
    const idleB = await projectTile(page, 2, 3, 2);
    const spanIdlePx = Math.hypot(idleB.x - idleA.x, idleB.y - idleA.y);

    await page.getByTestId('settings-btn').click();
    await expect(page.getByTestId('settings-drawer')).toBeVisible();
    await expect(page.getByTestId('audio-mute-btn')).toHaveText('音效开');
    await page.getByTestId('audio-mute-btn').click();
    await expect(page.getByTestId('audio-mute-btn')).toHaveText('静音');
    await page.getByTestId('audio-mute-btn').click();
    await expect(page.getByTestId('audio-mute-btn')).toHaveText('音效开');
    await expect(page.getByTestId('auto-end-turn-btn')).toHaveText('开启');
    await expect(page.getByTestId('auto-focus-btn')).toHaveText('推镜开');
    await expect(page.getByTestId('opponent-mode-btn')).toHaveText('热座');
    const drawerBox = await page.getByTestId('settings-drawer').boundingBox();
    expect(drawerBox).not.toBeNull();
    expect(drawerBox!.y + drawerBox!.height).toBeLessThanOrEqual(390);
    await page.getByTestId('scheme-quick-btn').click();

    // 点选 INF (1,3)：移动端平滑推近至 1.55×–1.80× 并居中行动包络
    const infPt = await projectTile(page, 1, 3, 5);
    await page.mouse.click(infPt.x, infPt.y);
    await expect(page.getByTestId('info-card')).toContainText('突击步兵');
    await waitForMoreFrames(page, 12);

    const zoomA = await projectTile(page, 1, 3, 2);
    const zoomB = await projectTile(page, 2, 3, 2);
    const spanZoomedPx = Math.hypot(zoomB.x - zoomA.x, zoomB.y - zoomA.y);
    expect(spanZoomedPx).toBeGreaterThan(spanIdlePx * 1.25);

    const shotPath = path.join(SCREENSHOT_DIR, 'm1-skirmish-mobile-844x390.png');
    await page.screenshot({ path: shotPath });

    // 执行待机移动至 (1,4)：由于己方 LT 与铸造厂仍有可操作空间，方案 B 保持近景锁存不回退
    const targetPt = await projectTile(page, 1, 4, 2);
    await page.mouse.click(targetPt.x, targetPt.y);
    await expect(page.getByTestId('action-menu')).toBeHidden();
    await waitForMoreFrames(page, 8);

    const latchA = await projectTile(page, 1, 3, 2);
    const latchB = await projectTile(page, 2, 3, 2);
    const spanLatchedPx = Math.hypot(latchB.x - latchA.x, latchB.y - latchA.y);
    expect(spanLatchedPx).toBeGreaterThan(spanIdlePx * 1.25);

    // 轻点空白平地 (3,3) 取消操作：平滑退回 1× 全景视野
    const emptyPt = await projectTile(page, 3, 3, 2);
    await page.mouse.click(emptyPt.x, emptyPt.y);
    await waitForMoreFrames(page, 14);

    const resetA = await projectTile(page, 1, 3, 2);
    const resetB = await projectTile(page, 2, 3, 2);
    const spanResetPx = Math.hypot(resetB.x - resetA.x, resetB.y - resetA.y);
    expect(Math.abs(spanResetPx - spanIdlePx)).toBeLessThan(3);

    expect(errors).toEqual([]);
  });

  test('back-row-behind-building-selection', async ({ page }) => {
    const errors = trackPageErrors(page);
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/?map=rivet_outpost&autostart=1');
    await waitForFrames(page, 10);

    // 将 P0 LT (2,1) 移动至铸造厂 (1,1) 正后方的平地 (1,0) 并待机
    const ltStart = await projectTile(page, 2, 1, 8);
    await page.mouse.click(ltStart.x, ltStart.y);
    await expect(page.getByTestId('info-card')).toContainText('轻型巡洋坦');

    const behindFactory = await projectTile(page, 1, 0, 2);
    await page.mouse.click(behindFactory.x, behindFactory.y);
    await expect(page.getByTestId('action-menu')).toBeVisible();
    await page.getByTestId('action-wait-btn').click();

    // 跳过 P0 Day 1 剩余行动，再跳过 P1 Day 1 推进至 P0 Day 2
    await page.getByTestId('end-turn-btn').click();
    await page.getByTestId('end-turn-btn').click();
    await expect(page.getByTestId('funds-readout')).toHaveText('4,000G');
    await page.getByTestId('end-turn-btn').click();
    await page.getByTestId('end-turn-btn').click();
    await expect(page.locator('.day-text')).toHaveText('Day 2');
    await dismissTurnBannerIfVisible(page);

    // 等待 Cardstock Peek 52% 渐隐与 Day 2 自动聚焦滑行、待机呼吸稳定
    await page.waitForTimeout(450);
    await waitForMoreFrames(page, 18, 45000);

    // 直接点击被 Factory (1,1) 上屋顶遮挡的 LT (1,0) 中上立牌区域：必须命中后排轻坦而非前方工厂造兵弹窗
    const occludedUpperTorso = await projectTile(page, 1, 0, 12);
    await page.mouse.click(occludedUpperTorso.x, occludedUpperTorso.y);
    await waitForFrames(page, 20);

    await expect(page.getByTestId('info-card')).toContainText('轻型巡洋坦');
    await expect(page.getByTestId('build-modal')).toBeHidden();

    const shotPath = path.join(SCREENSHOT_DIR, 'back-row-behind-building-selection.png');
    await page.screenshot({ path: shotPath });

    expect(errors).toEqual([]);
  });

  test('mode-switch-match-diorama-match', async ({ page }) => {
    const errors = trackPageErrors(page);
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/?map=rivet_outpost&autostart=1');
    await waitForFrames(page, 10);

    // match -> catalog -> diorama
    await page.getByTestId('settings-btn').click();
    await page.getByRole('button', { name: '纸艺图鉴' }).click();
    await page.getByRole('button', { name: '立体书' }).click();
    await waitForFrames(page, 6, 30000);
    await expect(page.getByTestId('macro-post-btn')).toBeVisible();

    // diorama -> match：必须完整清理 MacroPostPipeline 并重建对战棋盘与交互
    await page.getByRole('button', { name: '返回对战' }).click();
    await waitForFrames(page, 6);
    const ltPt = await projectTile(page, 2, 1, 6);
    await page.mouse.click(ltPt.x, ltPt.y);
    await expect(page.getByTestId('info-card')).toContainText('轻型巡洋坦');
    expect(errors).toEqual([]);
  });

  test('ai-turn-autofocus-and-skip', async ({ page }) => {
    const errors = trackPageErrors(page);
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/?map=rivet_outpost');
    await expect(page.getByTestId('launcher-modal')).toBeVisible();
    await expect(page.getByTestId('launcher-modal')).toContainText('FOLDOUT');
    await expect(page.getByTestId('launcher-modal')).toContainText('折页战记 · 战地沙盘手册');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'launcher-foldout-1280x720.png') });
    await expect(page.getByTestId('launcher-mode-ai')).toHaveClass(/is-active/);
    await page.getByTestId('start-rivet_outpost').click();
    await waitForFrames(page, 10);

    await expect(page.getByTestId('funds-readout')).toHaveText('3,000G');

    // Day 1 结束回合 -> AI 开播，立即验证横幅出现与「跳过」一键结算推进至 Day 2
    await page.getByTestId('end-turn-btn').click();
    await page.getByTestId('end-turn-btn').click();
    if (await page.getByTestId('ai-skip-btn').isVisible().catch(() => false)) {
      await page.getByTestId('ai-skip-btn').dispatchEvent('click').catch(() => {});
    }
    await expect(page.getByTestId('ai-turn-banner')).toBeHidden();
    await expect(page.locator('.day-text')).toHaveText('Day 2');
    await expect(page.getByTestId('funds-readout')).toHaveText('6,000G');

    // Day 2 结束回合 -> 切换 2.5× 加速等待 AI 自动跟焦打完并切回 Day 3
    await page.getByTestId('end-turn-btn').click();
    await page.getByTestId('end-turn-btn').click();
    if (await page.getByTestId('ai-speed-btn').isVisible().catch(() => false)) {
      await page.getByTestId('ai-speed-btn').dispatchEvent('click').catch(() => {});
    }
    await expect(page.locator('.day-text')).toHaveText('Day 3');
    await expect(page.getByTestId('ai-turn-banner')).toBeHidden();
    await waitForMoreFrames(page, 10);

    const shotPath = path.join(SCREENSHOT_DIR, 'ai-skirmish-day2-1280x720.png');
    await page.screenshot({ path: shotPath });

    expect(errors).toEqual([]);
  });

  test('m2a-commander-hangar-deploy-and-swap', async ({ page }) => {
    test.setTimeout(180_000);
    const errors = trackPageErrors(page);
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/?map=rivet_outpost');
    await expect(page.getByTestId('launcher-modal')).toBeVisible();
    await expect(page.getByTestId('launcher-co-picker')).toBeVisible();

    // 选择罗宾（主）与希尔达（副），切换热座模式后开始对局
    await page.getByTestId('pick-co-robin').click();
    await page.getByTestId('pick-co-hilda').click();
    await page.getByTestId('launcher-mode-hotseat').click();
    await page.getByTestId('start-rivet_outpost').click();
    await waitForFrames(page, 2, 60_000);
    await dismissTurnBannerIfVisible(page);

    // Day 1: 可在行动前切换一次主副席（罗宾 <-> 希尔达），切换后本回合禁用换席按钮
    await expect(page.getByTestId('swap-co-btn')).toBeEnabled();
    await expect(page.getByTestId('info-card')).toContainText('主 罗宾');
    await page.getByTestId('swap-co-btn').click();
    await expect(page.getByTestId('info-card')).toContainText('主 希尔达');
    await expect(page.getByTestId('swap-co-btn')).toBeDisabled();

    // Day 1 此时 HQ 尚未解锁（Day 3 解锁）
    const hqPt = await projectTile(page, 0, 1, 4);
    await page.mouse.click(hqPt.x, hqPt.y);
    await expect(page.getByTestId('hq-modal')).toBeVisible();
    await expect(page.getByTestId('deploy-co-hilda')).toBeDisabled();
    await expect(page.getByTestId('deploy-co-hilda')).toContainText('Day 3 解锁');
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('hq-modal')).toBeHidden();

    // 推进至 Day 3 Player 0（Day 1 P0->P1->Day 2 P0->P1->Day 3 P0）
    for (let i = 0; i < 4; i++) {
      await page.getByTestId('end-turn-btn').dispatchEvent('click');
      await expect(page.getByTestId('end-turn-btn')).toHaveText('确认结束?');
      await page.getByTestId('end-turn-btn').dispatchEvent('click');
    }
    await expect(page.locator('.day-text')).toHaveText('Day 3');
    await dismissTurnBannerIfVisible(page);
    await expect(page.getByTestId('swap-co-btn')).toBeEnabled();

    // Day 3 点击 HQ (0,1) 打开机库整备单并免费出击希尔达（天穹之耳 HOW）
    const hqPtDay3 = await projectTile(page, 0, 1, 4);
    await page.mouse.click(hqPtDay3.x, hqPtDay3.y);
    await expect(page.getByTestId('hq-modal')).toBeVisible();
    await expect(page.getByTestId('deploy-co-hilda')).toBeEnabled();
    await expect(page.getByTestId('deploy-co-hilda')).toContainText('免费出击 (0G)');
    await page.getByTestId('deploy-co-hilda').click();
    await expect(page.getByTestId('hq-modal')).toBeHidden();

    await waitForMoreFrames(page, 4);
    await expect(page.getByTestId('co-badge-hilda')).toBeVisible();
    await expect(page.getByTestId('co-badge-hilda')).toContainText('主将');
    await expect(page.getByTestId('co-d2d-status')).toHaveText('D2D 生效');
    await expect(page.getByTestId('info-card')).toContainText('天穹之耳★');

    const shotPath = path.join(SCREENSHOT_DIR, 'm2a-commander-vehicle-1280x720.png');
    await page.screenshot({ path: shotPath });

    expect(errors).toEqual([]);
  });

  test('m2b-commander-powers-tag-and-cutin', async ({ page }) => {
    test.setTimeout(240_000);
    const errors = trackPageErrors(page);
    await page.setViewportSize({ width: 1280, height: 720 });

    // 1. 验证开局手册中的双重轰鸣开关与羁绊预览
    await page.goto('/?map=rivet_outpost');
    await expect(page.getByTestId('launcher-modal')).toBeVisible();
    await expect(page.getByTestId('launcher-tag-toggle')).toHaveText('双重轰鸣：开');
    await page.getByTestId('launcher-tag-toggle').click();
    await expect(page.getByTestId('launcher-tag-toggle')).toHaveText('双重轰鸣：关');
    await page.getByTestId('launcher-tag-toggle').click();
    await expect(page.getByTestId('launcher-synergy-line')).toContainText('热血钻头');

    // 2. 加载含双将满能量的对局，验收 [COP / SCOP / 双重轰鸣] 印章触控热区、Gainax Cut-in 与二段雷暴天气
    await page.goto('/?map=rivet_outpost&autostart=1&co1=blaze&co2=noah&e2e_m2b=tag');
    await waitForFrames(page, 1, 90_000);

    await expect(page.locator('.day-text')).toHaveText('Day 5');
    await expect(page.getByTestId('activate-cop-btn')).toBeVisible();
    await expect(page.getByTestId('activate-scop-btn')).toBeVisible();
    await expect(page.getByTestId('activate-tag-btn')).toBeVisible();
    await expect(page.getByTestId('co-power-ready-blaze')).toBeVisible();

    // 直接点击棋盘上满气的 CO 单位（P0 HQ (0,1) 上出击的布雷兹座驾）打开行动菜单，也可直接触发必杀
    const coUnitPt = await projectTile(page, 0, 1, 6);
    await page.mouse.click(coUnitPt.x, coUnitPt.y);
    const inPlacePt = await projectTile(page, 0, 1, 6);
    await page.mouse.click(inPlacePt.x, inPlacePt.y);
    await expect(page.getByTestId('action-menu')).toBeVisible();
    await expect(page.getByTestId('action-power-tag-btn')).toBeVisible();
    await expect(page.getByTestId('action-power-scop-btn')).toBeVisible();
    await expect(page.getByTestId('action-power-cop-btn')).toBeVisible();
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');

    const tagBtnBox = await page.getByTestId('activate-tag-btn').boundingBox();
    expect(tagBtnBox).not.toBeNull();
    expect(tagBtnBox!.width).toBeGreaterThanOrEqual(43.5);
    expect(tagBtnBox!.height).toBeGreaterThanOrEqual(43.5);

    // 发动 Tag Power（双重轰鸣）：展示 Gainax 3:1 双将斜切横幅并截图
    await page.getByTestId('activate-tag-btn').click();
    await expect(page.getByTestId('power-cutin-banner')).toBeVisible();
    await expect(page.getByTestId('power-cutin-banner')).toContainText('布雷兹');
    await expect(page.getByTestId('power-cutin-banner')).toContainText('诺亚');
    await expect(page.getByTestId('power-cutin-banner')).toContainText('燃烧吧，钢铁之魂！');
    await expect(page.getByTestId('active-power-chip')).toHaveText('TAG R1');
    await expect(page.getByTestId('active-power-card-p0')).toContainText('双重轰鸣');
    await page.waitForTimeout(240);

    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'm2b-tag-cutin-1280x720.png') });
    await page.evaluate(() => document.querySelector<HTMLElement>('[data-testid="power-cutin-banner"]')?.click());
    await expect(page.getByTestId('power-cutin-banner')).toBeHidden();
    await expect(page.getByTestId('active-power-card-p0')).toBeVisible();

    // 结束第 1 回合 -> 自动进入 Tag Turn 2（不增加 Day、诺亚接力天罚雷暴、天降纸片雨丝与冷蓝雷暴光照）
    await page.getByTestId('end-turn-btn').dispatchEvent('click');
    await expect(page.getByTestId('end-turn-btn')).toHaveText('确认结束?');
    await page.getByTestId('end-turn-btn').dispatchEvent('click');

    await expect(page.locator('.day-text')).toHaveText('Day 5');
    await expect(page.getByTestId('active-power-chip')).toHaveText('TAG R2');
    await expect(page.getByTestId('active-power-card-p0')).toContainText('诺亚');
    await expect(page.getByTestId('weather-chip')).toHaveText('雷暴 2D');
    await expect(page.getByTestId('power-cutin-banner')).toContainText('天罚雷暴');
    await page.evaluate(() => document.querySelector<HTMLElement>('[data-testid="power-cutin-banner"]')?.click());
    await expect(page.getByTestId('power-cutin-banner')).toBeHidden();

    await waitForMoreFrames(page, 2, 60000);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'm2b-storm-weather-1280x720.png') });

    expect(errors).toEqual([]);
  });

  test('m3a-campaign-prologue-and-receipt', async ({ page }) => {
    test.setTimeout(240_000);
    const errors = trackPageErrors(page);
    await page.setViewportSize({ width: 1280, height: 720 });

    // 1. 预置 0-1 通关进度以按序解锁 0-2；验证战区图默认视图、[切换列表] 切换及 0-3 顺序锁定
    await page.addInitScript(() => {
      if (!window.localStorage.getItem('ironstack_campaign_v1')) {
        window.localStorage.setItem(
          'ironstack_campaign_v1',
          JSON.stringify({
            prologue_0_1: { bestScore: 280, bestRank: 'A', bestDays: 4 }
          })
        );
      }
    });
    await page.goto('/?map=rivet_outpost');
    await expect(page.getByTestId('launcher-modal')).toBeVisible();
    await page.getByTestId('launcher-tab-campaign').dispatchEvent('click');
    await expect(page.getByTestId('world-map-view')).toBeVisible();
    await expect(page.getByTestId('world-node-prologue_0_1')).toBeEnabled();
    await expect(page.getByTestId('world-node-prologue_0_2')).toBeEnabled();
    await expect(page.getByTestId('world-node-prologue_0_3')).toBeDisabled();

    await page.getByTestId('campaign-view-toggle-btn').dispatchEvent('click');
    await expect(page.getByTestId('start-prologue_0_1')).toBeVisible();
    await expect(page.getByTestId('start-prologue_0_2')).toBeVisible();
    await expect(page.getByTestId('start-prologue_0_3')).toBeVisible();
    await expect(page.getByTestId('start-prologue_0_3')).toBeDisabled();
    await expect(page.getByTestId('campaign-rank-prologue_0_2')).toHaveText('待出击');

    await page.getByTestId('start-prologue_0_2').dispatchEvent('click');
    await waitForFrames(page, 2, 60_000);

    await expect(page.getByTestId('story-theater-modal')).toBeVisible();
    await expect(page.getByTestId('briefing-dossier-panel')).toBeVisible();
    await page.getByTestId('dossier-hotspot-0').dispatchEvent('click');
    await expect(page.getByTestId('briefing-hotspot-detail')).toContainText('天元螺旋机库');
    await page.getByTestId('story-skip-btn').dispatchEvent('click');
    await expect(page.getByTestId('story-theater-modal')).toBeHidden();

    await expect(page.getByTestId('objective-chip')).toHaveText('坚守 1/6D');
    await expect(page.getByTestId('tutorial-sticky')).toBeVisible();
    await expect(page.getByTestId('tutorial-sticky')).toContainText('简报 0-2 · 铁壁防线');
    await expect(page.getByTestId('mission-checklist')).toBeVisible();
    const dismissBox = await page.getByTestId('dismiss-hint-btn').boundingBox();
    expect(dismissBox).not.toBeNull();
    expect(dismissBox!.width).toBeGreaterThanOrEqual(43.5);
    expect(dismissBox!.height).toBeGreaterThanOrEqual(43.5);

    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'm3a-prologue-sticky-1280x720.png') });
    const checklistFocus0 = page.getByTestId('checklist-focus-0');
    if (await checklistFocus0.isVisible()) {
      await checklistFocus0.dispatchEvent('click');
    }
    await page.getByTestId('dismiss-hint-btn').dispatchEvent('click');
    await expect(page.getByTestId('tutorial-sticky')).toBeHidden();
    await expect(page.getByTestId('mission-briefing-pill')).toBeVisible();
    await expect(page.getByTestId('mission-briefing-pill')).toContainText('0-2 要务');

    await page.getByTestId('mission-briefing-pill').dispatchEvent('click');
    await expect(page.getByTestId('tutorial-sticky')).toBeVisible();
    await expect(page.getByTestId('mission-checklist')).toBeVisible();
    await page.getByTestId('dismiss-hint-btn').dispatchEvent('click');
    await expect(page.getByTestId('tutorial-sticky')).toBeHidden();

    // 2. 加载第 6 天防线结算调试态 -> 结束 P1 第 6 天触发坚守胜利与 300 分 S 级热敏收据，并解锁 0-3
    await page.goto('/?map=prologue_0_2&autostart=1&e2e_m3a=win');
    await waitForFrames(page, 2, 60_000);
    await page.getByTestId('end-turn-btn').dispatchEvent('click');
    await expect(page.getByTestId('end-turn-btn')).toHaveText('确认结束?');
    await page.getByTestId('end-turn-btn').dispatchEvent('click');

    await expect(page.getByTestId('victory-modal')).toBeVisible();
    await expect(page.getByTestId('victory-rank-stamp')).toHaveText('S');
    await expect(page.getByTestId('victory-score-breakdown')).toContainText('速度');
    await expect(page.getByTestId('victory-score-breakdown')).toContainText('战力');
    await expect(page.getByTestId('victory-score-breakdown')).toContainText('技术');

    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'm3a-victory-receipt-1280x720.png') });
    await page.getByTestId('victory-continue-btn').dispatchEvent('click');
    await expect(page.getByTestId('endgame-co-speech')).toBeVisible();
    await expect(page.getByTestId('speech-next-mission-btn')).toContainText('0-3');
    await page.getByTestId('speech-launcher-btn').dispatchEvent('click');
    await expect(page.getByTestId('launcher-modal')).toBeVisible();
    await expect(page.getByTestId('world-map-view')).toBeVisible();
    await expect(page.getByTestId('world-node-rank-prologue_0_2')).toHaveText('S');
    await expect(page.getByTestId('world-node-prologue_0_3')).toBeEnabled();
    await page.getByTestId('campaign-view-toggle-btn').dispatchEvent('click');
    await expect(page.getByTestId('campaign-rank-prologue_0_2')).toContainText('S 级');

    expect(errors).toEqual([]);
  });

  test('m3b-fog-ambush-and-hotseat-curtain', async ({ page }) => {
    test.setTimeout(180_000);
    const errors = trackPageErrors(page);
    await page.setViewportSize({ width: 1280, height: 720 });

    // 1. 进入 1-1 迷雾哨站，验证迷雾标签、森林隐蔽角标与暖棕手绘侦察边线
    await page.goto('/?map=campaign_1_1&autostart=1');
    await waitForFrames(page, 6);

    await expect(page.getByTestId('fog-chip')).toHaveText('迷雾');
    await expect(page.getByTestId('objective-chip')).toHaveText('1-1 · 限 12D');
    await expect(page.getByTestId('tutorial-sticky')).toContainText('简报 1-1 · 迷雾哨站');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'm3b-fog-outpost-1280x720.png') });
    await page.getByTestId('dismiss-hint-btn').click();
    await expect(page.getByTestId('tutorial-sticky')).toBeHidden();

    // 点选森林格 (3, 4) 中的我方侦察车，验证森林隐蔽角标显现
    const sctPt = await projectTile(page, 3, 4, 6);
    await page.mouse.click(sctPt.x, sctPt.y);
    await expect(page.getByTestId('info-card')).toContainText('轮式侦察车');
    await expect(page.getByTestId('concealed-badge')).toHaveText('隐蔽');

    // 收起第二条战术贴士并悬停桥梁 (6, 4)，验证插件 1 个体视野圈 + 探路新开雾格预标并拍图
    const sticky = page.getByTestId('tutorial-sticky');
    if (await sticky.isVisible()) {
      await page.getByTestId('dismiss-hint-btn').click();
      await expect(sticky).toBeHidden();
    }
    const bridgePt = await projectTile(page, 6, 4, 4);
    await page.mouse.move(bridgePt.x, bridgePt.y);
    await waitForMoreFrames(page, 5, 30000);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'm3b-fog-scout-preview-1280x720.png') });

    // 点击移动至 (6, 4) 并待命，验证插件 2 揭雾翻折消散与零控制台错误
    await page.mouse.click(bridgePt.x, bridgePt.y);
    await expect(page.getByTestId('action-menu')).toBeVisible();
    await page.getByTestId('action-wait-btn').click();
    await expect(page.getByTestId('action-menu')).toBeHidden();
    await waitForMoreFrames(page, 8, 30000);

    // 2. 验证开局 [战争迷雾：开/关] 与双人热座换手保密遮罩卡
    await page.goto('/?map=rivet_outpost');
    await expect(page.getByTestId('launcher-modal')).toBeVisible();
    await expect(page.getByTestId('launcher-fog-toggle')).toHaveText('战争迷雾：关');
    await page.getByTestId('launcher-mode-hotseat').click();
    await page.getByTestId('launcher-fog-toggle').click();
    await expect(page.getByTestId('launcher-fog-toggle')).toHaveText('战争迷雾：开');
    await page.getByTestId('start-rivet_outpost').click();
    await waitForFrames(page, 6);
    await dismissTurnBannerIfVisible(page);

    await expect(page.getByTestId('fog-chip')).toHaveText('迷雾');
    await page.getByTestId('end-turn-btn').click();
    await expect(page.getByTestId('end-turn-btn')).toHaveText('确认结束?');
    await page.getByTestId('end-turn-btn').click();

    await expect(page.getByTestId('fog-handoff-modal')).toBeVisible();
    await expect(page.getByTestId('fog-handoff-modal')).toContainText('蔚蓝同盟');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'm3b-hotseat-curtain-1280x720.png') });
    await page.getByTestId('reveal-fog-turn-btn').click();
    await expect(page.getByTestId('fog-handoff-modal')).toBeHidden();

    expect(errors).toEqual([]);
  });

  test('m3c-airfield-conduit-and-campaign-act1', async ({ page }) => {
    test.setTimeout(180_000);
    const errors = trackPageErrors(page);
    await page.setViewportSize({ width: 1280, height: 720 });

    // 1. 验证开局菜单新增两张遭遇战图「云端空港」与「黄铜管廊」，点击启动云端空港
    await page.goto('/?map=rivet_outpost');
    await expect(page.getByTestId('launcher-modal')).toBeVisible();
    await expect(page.getByTestId('start-skyline_airfield')).toBeVisible();
    await expect(page.getByTestId('start-brass_conduit')).toBeVisible();

    await page.getByTestId('start-skyline_airfield').click();
    await waitForFrames(page, 6);
    await expect(page.getByTestId('launcher-modal')).toBeHidden();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'm3c-skyline-airfield-1280x720.png') });

    // 2. 启动战役 1-3「烟囱管廊」，验证常驻煤烟标签（无 1D 后缀）、迷雾标签、99HP 管线墙与手稿迷雾
    await page.goto('/?map=campaign_1_3&autostart=1');
    await waitForFrames(page, 6);

    await expect(page.getByTestId('weather-chip')).toHaveText('煤烟');
    await expect(page.getByTestId('fog-chip')).toHaveText('迷雾');
    await expect(page.getByTestId('objective-chip')).toHaveText('1-3 · 限 15D');
    await expect(page.getByTestId('tutorial-sticky')).toContainText('简报 1-3 · 烟囱管廊');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'm3c-campaign-smog-conduit-1280x720.png') });

    expect(errors).toEqual([]);
  });

  test('ux-focus-capture-bar-and-move-range', async ({ page }) => {
    test.setTimeout(180_000);
    const errors = trackPageErrors(page);
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/?map=rivet_outpost&autostart=1');
    await waitForFrames(page, 10);

    // 1. 选定 P0 突击步兵 (1,3)，实拍青蓝水彩高对比移动范围 + 待命单位/铸造厂呼吸高光
    const infPt = await projectTile(page, 1, 3, 5);
    await page.mouse.click(infPt.x, infPt.y);
    await waitForFrames(page, 6);
    await expect(page.getByTestId('info-card')).toContainText('突击步兵');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'ux-move-range-highlight-1280x720.png') });

    // 2. 进城 (2,3) 首次占领 (10/20)：核验头顶悬浮进度条
    const cityPt = await projectTile(page, 2, 3, 3);
    await page.mouse.click(cityPt.x, cityPt.y);
    await expect(page.getByTestId('action-menu')).toBeVisible();
    await page.locator('.action-btn.is-capture').click();
    await expect(page.getByTestId('unit-capture-pill-u_2')).toContainText('10/20');

    // 3. 推进至 Day 2，确认未满占领建筑与底角情报卡进度条、以及误移开时弹出「移开将清零占领 (10/20)！」拦截警告
    await page.getByTestId('end-turn-btn').click();
    await page.getByTestId('end-turn-btn').click();
    await expect(page.getByTestId('funds-readout')).toHaveText('4,000G');
    await page.getByTestId('end-turn-btn').click();
    await page.getByTestId('end-turn-btn').click();
    await expect(page.locator('.day-text')).toHaveText('Day 2');
    await dismissTurnBannerIfVisible(page);
    await waitForMoreFrames(page, 8, 30000);

    const capInfPt = await projectTile(page, 2, 3, 5);
    await page.mouse.click(capInfPt.x, capInfPt.y);
    await expect(page.getByTestId('info-capture-bar')).toContainText('10/20');

    const awayPt = await projectTile(page, 2, 2, 2);
    await page.mouse.click(awayPt.x, awayPt.y);
    await expect(page.getByTestId('abandon-capture-warning')).toContainText('10/20');
    await expect(page.getByTestId('action-wait-btn')).toContainText('放弃占领待机');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'ux-capture-guard-1280x720.png') });
    await page.locator('.action-menu .action-btn.is-cancel').click();
    await expect(page.getByTestId('action-menu')).toBeHidden();

    expect(errors).toEqual([]);
  });

  test('title-screen-and-zero-button-overflow', async ({ page }) => {
    test.setTimeout(360_000);
    const errors = trackPageErrors(page);
    const collectButtonOverflows = async () =>
      page.evaluate(() => {
        const out: string[] = [];
        const buttons = document.querySelectorAll<HTMLElement>('.touch-btn');
        for (const el of buttons) {
          const rect = el.getBoundingClientRect();
          if (rect.width <= 0 || rect.height <= 0) continue;
          if (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1) {
            out.push(`${el.textContent?.trim() ?? ''}(${el.scrollWidth}>${el.clientWidth})`);
          }
        }
        return out;
      });

    // 1. 桌面 1280×720 根路径默认进入开场 Welcome Page（浅景深巡礼 + 定制 SVG 徽标 + 点击开始；关闭自动前情提要以防低速软渲染中途遮挡）
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/?prologue_idle_ms=0');
    await waitForFrames(page, 8);

    await expect(page.getByTestId('welcome-screen')).toBeVisible();
    await expect(page.getByTestId('welcome-emblem')).toBeVisible();
    await expect(page.getByTestId('welcome-start-prompt')).toBeVisible();
    await expect(page.getByTestId('title-audio-btn')).toBeVisible();
    await expect(page.getByTestId('title-campaign-btn')).toBeHidden();
    await expect(page.getByTestId('launcher-modal')).toBeHidden();
    expect(await collectButtonOverflows()).toEqual([]);

    // 切换静音仅改变按钮文案，不退出欢迎页
    await page.getByTestId('title-audio-btn').click();
    await expect(page.getByTestId('title-audio-btn')).toHaveText('静音');
    await expect(page.getByTestId('welcome-screen')).toBeVisible();
    await page.getByTestId('title-audio-btn').click();
    await expect(page.getByTestId('title-audio-btn')).toHaveText('音效开');

    // 验证 3D 巡礼相机在持续平滑平移
    const tourPtA = await projectTile(page, 5, 3, 4);
    await page.waitForTimeout(360);
    await waitForMoreFrames(page, 6, 30000);
    const tourPtB = await projectTile(page, 5, 3, 4);
    expect(Math.hypot(tourPtB.x - tourPtA.x, tourPtB.y - tourPtA.y)).toBeGreaterThan(1.5);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'welcome-page-1280x720.png') });

    // 2. 手机横屏 844×390 Welcome Page 同样零溢出且中景视野通透
    await page.setViewportSize({ width: 844, height: 390 });
    await waitForFrames(page, 4, 30000);
    await expect(page.getByTestId('welcome-screen')).toBeVisible();
    expect(await collectButtonOverflows()).toEqual([]);
    const emblemBox = await page.getByTestId('welcome-emblem').boundingBox();
    const promptBox = await page.getByTestId('welcome-start-prompt').boundingBox();
    expect(emblemBox).not.toBeNull();
    expect(promptBox).not.toBeNull();
    expect(emblemBox!.y).toBeGreaterThanOrEqual(0);
    expect(promptBox!.y + promptBox!.height).toBeLessThanOrEqual(390);
    expect(promptBox!.y - (emblemBox!.y + emblemBox!.height)).toBeGreaterThanOrEqual(40);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'welcome-page-mobile-844x390.png') });

    // 3. 切回桌面点击任意处翻开战记 -> 一镜拉远定格至书签主菜单
    await page.setViewportSize({ width: 1280, height: 720 });
    await waitForFrames(page, 4, 30000);
    await page.getByTestId('welcome-screen').click();
    await expect(page.getByTestId('welcome-screen')).toBeHidden();
    await expect(page.getByTestId('title-screen')).toContainText('折页战记');
    await expect(page.getByTestId('title-campaign-btn')).toBeVisible();
    await expect(page.getByTestId('title-skirmish-btn')).toBeVisible();
    await expect(page.getByTestId('title-diorama-btn')).toBeVisible();
    await expect(page.getByTestId('title-catalog-btn')).toBeVisible();
    await page.waitForTimeout(750);
    await waitForMoreFrames(page, 6, 30000);
    expect(await collectButtonOverflows()).toEqual([]);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'title-screen-1280x720.png') });

    // 4. 点击「遭遇战」进入选单，验证无内部代号、零按钮文字溢出，返回首页不重复弹欢迎页
    await page.getByTestId('title-skirmish-btn').click();
    await expect(page.getByTestId('launcher-modal')).toBeVisible();
    await expect(page.getByTestId('launcher-mode-ai')).toHaveText('人机对战');
    expect(await collectButtonOverflows()).toEqual([]);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'launcher-clean-1280x720.png') });

    // 5. 选单返回首页 -> 立体书展示 -> 返回首页（均直达主菜单，不再重弹 Welcome Page）
    await page.getByTestId('launcher-home-btn').click();
    await expect(page.getByTestId('title-campaign-btn')).toBeVisible();
    await expect(page.getByTestId('welcome-screen')).toBeHidden();
    await page.getByTestId('title-diorama-btn').click();
    await waitForFrames(page, 6, 30000);
    await expect(page.getByTestId('title-screen')).toBeHidden();
    await page.getByRole('button', { name: '返回首页' }).click();
    await expect(page.getByTestId('title-campaign-btn')).toBeVisible();
    await expect(page.getByTestId('welcome-screen')).toBeHidden();

    // 6. 手机横屏 844×390 下主菜单与选单同样零按钮溢出
    await page.setViewportSize({ width: 844, height: 390 });
    await waitForFrames(page, 4, 30000);
    await expect(page.getByTestId('title-campaign-btn')).toBeVisible();
    expect(await collectButtonOverflows()).toEqual([]);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'title-screen-mobile-844x390.png') });

    await page.getByTestId('title-skirmish-btn').click();
    await expect(page.getByTestId('launcher-modal')).toBeVisible();
    expect(await collectButtonOverflows()).toEqual([]);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'launcher-mobile-844x390.png') });

    // 7. 验证 ?skip_welcome=1 可直达主菜单
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/?skip_welcome=1');
    await waitForFrames(page, 6, 30000);
    await expect(page.getByTestId('welcome-screen')).toBeHidden();
    await expect(page.getByTestId('title-campaign-btn')).toBeVisible();

    expect(errors).toEqual([]);
  });

  test('campaign-story-theater-and-ariel-unlock', async ({ page }) => {
    test.setTimeout(360_000);
    const errors = trackPageErrors(page);

    // 1. 预置通关至 2-2（尚未通关 2-3）：遭遇战选将池隐藏爱芮尔（仅 11 枚 CO 卡、pick-co-ariel 数量为 0），避免提前剧透
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.addInitScript(() => {
      if (!window.localStorage.getItem('ironstack_campaign_v1')) {
        window.localStorage.setItem(
          'ironstack_campaign_v1',
          JSON.stringify({
            campaign_2_2: { bestScore: 280, bestRank: 'A', bestDays: 7 }
          })
        );
      }
    });
    await page.goto('/?map=rivet_outpost');
    await expect(page.getByTestId('launcher-modal')).toBeVisible();
    await expect(page.getByTestId('pick-co-ariel')).toHaveCount(0);
    await expect(page.locator('[data-testid^="pick-co-"]')).toHaveCount(11);
    expect(await collectButtonOverflows(page)).toEqual([]);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'launcher-ariel-locked-1280x720.png') });

    await page.getByTestId('launcher-tab-campaign').dispatchEvent('click');
    await expect(page.getByTestId('world-map-view')).toBeVisible();
    await expect(page.getByTestId('world-node-campaign_2_3')).toBeEnabled();
    await expect(page.getByTestId('world-node-campaign_2_4')).toBeDisabled();
    await page.getByTestId('campaign-view-toggle-btn').dispatchEvent('click');
    await expect(page.getByTestId('start-campaign_1_4')).toBeEnabled();
    await expect(page.getByTestId('start-campaign_2_1')).toBeEnabled();
    await expect(page.getByTestId('start-campaign_2_2')).toBeEnabled();
    await expect(page.getByTestId('start-campaign_2_3')).toBeEnabled();
    await expect(page.getByTestId('start-campaign_2_4')).toBeDisabled();

    // 2. 启动 2-3 白羽出击 -> 验证战前军情卷宗 + 单侧折页战情剧场桌面/手机横屏、记录抽屉与实时要务清单
    await page.getByTestId('start-campaign_2_3').dispatchEvent('click');
    await waitForFrames(page, 2, 60_000);
    await expect(page.getByTestId('story-theater-modal')).toBeVisible();
    await expect(page.getByTestId('briefing-dossier-panel')).toBeVisible();
    await expect(page.getByTestId('briefing-cg-banner')).toBeVisible();
    await page.waitForFunction(
      () => {
        const img = document.querySelector<HTMLImageElement>('.briefing-cg-img');
        return Boolean(
          img &&
            img.getAttribute('src')?.includes('cg_act2_white_feather.webp') &&
            img.complete &&
            img.naturalWidth > 0
        );
      },
      null,
      { polling: 30, timeout: 10_000 }
    );
    await page.getByTestId('dossier-hotspot-1').dispatchEvent('click');
    await expect(page.getByTestId('briefing-hotspot-detail')).toContainText('末日巨像防区');
    expect(await collectButtonOverflows(page)).toEqual([]);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'story-dossier-2-3-1280x720.png') });

    await page.setViewportSize({ width: 844, height: 390 });
    await page.evaluate(() => window.dispatchEvent(new Event('resize')));
    await page.waitForFunction(() => document.documentElement.style.getPropertyValue('--app-vh') === '3.9px');
    expect(await collectButtonOverflows(page)).toEqual([]);
    const mobileEnterBox = await page.getByTestId('briefing-enter-dialogue-btn').boundingBox();
    expect(mobileEnterBox).not.toBeNull();
    expect(mobileEnterBox!.y + mobileEnterBox!.height).toBeLessThanOrEqual(390.5);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'story-dossier-mobile-844x390.png') });

    await page.setViewportSize({ width: 1280, height: 720 });
    await page.evaluate(() => window.dispatchEvent(new Event('resize')));
    await page.waitForFunction(() => document.documentElement.style.getPropertyValue('--app-vh') === '7.2px');
    await page.getByTestId('briefing-enter-dialogue-btn').dispatchEvent('click');
    await expect(page.getByTestId('briefing-dossier-panel')).toBeHidden();
    await expect(page.locator('.story-portrait-slot')).toHaveCount(1);
    await expect(page.getByTestId('story-dialogue-text')).toContainText('末日巨像');
    expect(await collectButtonOverflows(page)).toEqual([]);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'story-theater-2-3-1280x720.png') });

    await page.setViewportSize({ width: 844, height: 390 });
    await page.evaluate(() => window.dispatchEvent(new Event('resize')));
    await page.waitForFunction(() => document.documentElement.style.getPropertyValue('--app-vh') === '3.9px');
    await expect(page.locator('.story-portrait-slot')).toHaveCount(1);
    expect(await collectButtonOverflows(page)).toEqual([]);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'story-theater-mobile-844x390.png') });

    await page.setViewportSize({ width: 1280, height: 720 });
    await page.evaluate(() => window.dispatchEvent(new Event('resize')));
    await page.waitForFunction(() => document.documentElement.style.getPropertyValue('--app-vh') === '7.2px');

    for (const targetStep of ['2/7', '3/7', '4/7']) {
      for (let attempt = 0; attempt < 3; attempt++) {
        if ((await page.locator('.story-step-count').textContent())?.trim() === targetStep) break;
        await page.getByTestId('story-next-btn').dispatchEvent('click');
      }
      await expect(page.locator('.story-step-count')).toHaveText(targetStep);
    }
    await expect(page.getByTestId('story-dialogue-text')).toContainText('白羽传令号');

    await page.getByTestId('story-backlog-btn').dispatchEvent('click');
    await expect(page.getByTestId('story-backlog-drawer')).toBeVisible();
    await expect(page.locator('.story-backlog-entry')).toHaveCount(4);
    await expect(page.getByTestId('story-backlog-drawer')).toContainText('末日巨像');
    await expect(page.getByTestId('story-backlog-drawer')).toContainText('白羽传令号');

    await page.getByTestId('story-toggle-dossier-btn').dispatchEvent('click');
    await expect(page.getByTestId('briefing-dossier-panel')).toBeVisible();
    await page.getByTestId('briefing-enter-dialogue-btn').dispatchEvent('click');
    await expect(page.getByTestId('briefing-dossier-panel')).toBeHidden();
    await expect(page.locator('.story-portrait-slot')).toHaveCount(1);

    await page.getByTestId('story-skip-btn').dispatchEvent('click');
    await expect(page.getByTestId('story-theater-modal')).toBeHidden();

    await expect(page.getByTestId('tutorial-sticky')).toBeVisible();
    await expect(page.getByTestId('mission-checklist')).toBeVisible();
    await expect(page.getByTestId('tutorial-sticky-avatar')).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'tutorial-sticky-avatar-1280x720.png') });

    // 3. 写入 campaign_2_3 通关存档 -> 刷新进入遭遇战选单，爱芮尔现身（12 位全数陈列）且可编入「白羽炽拳」羁绊
    await page.evaluate(() => {
      window.localStorage.setItem(
        'ironstack_campaign_v1',
        JSON.stringify({
          campaign_2_3: { bestScore: 292, bestRank: 'S', bestDays: 9 }
        })
      );
    });
    await page.goto('/?map=rivet_outpost');
    await expect(page.getByTestId('launcher-modal')).toBeVisible();
    await expect(page.locator('[data-testid^="pick-co-"]')).toHaveCount(12);
    const arielUnlocked = page.getByTestId('pick-co-ariel');
    await expect(arielUnlocked).toBeVisible();
    await expect(arielUnlocked).toBeEnabled();
    await arielUnlocked.dispatchEvent('click');
    await page.getByTestId('pick-co-blaze').dispatchEvent('click');
    await expect(page.getByTestId('launcher-synergy-line')).toContainText('白羽炽拳 +20%');
    expect(await collectButtonOverflows(page)).toEqual([]);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'launcher-ariel-unlocked-1280x720.png') });

    // 验证 2-3 通关后点击主将槽位人物志按钮，ArchiveModal 完整揭示「折页参谋」、「白羽传令号」与羁绊
    await page.getByTestId('inspect-co-ariel').dispatchEvent('click');
    const archiveModal = page.getByTestId('archive-modal');
    await expect(archiveModal).toBeVisible();
    await expect(page.getByTestId('archive-co-detail')).toContainText('折页参谋');
    await expect(page.getByTestId('archive-vehicle-box')).toContainText('白羽传令号');
    await page.getByTestId('archive-tab-bonds').dispatchEvent('click');
    await expect(page.getByTestId('archive-bond-ariel-blaze')).toBeVisible();
    await page.getByTestId('archive-close-btn').dispatchEvent('click');
    await expect(archiveModal).toBeHidden();

    expect(errors).toEqual([]);
  });

  test('fhd-1920x1080-ui-and-portraits-scale', async ({ page }) => {
    test.setTimeout(420_000);
    const errors = trackPageErrors(page);
    await page.setViewportSize({ width: 1920, height: 1080 });

    const collectButtonOverflows = async (): Promise<string[]> =>
      page.evaluate(() => {
        const out: string[] = [];
        const buttons = Array.from(document.querySelectorAll('button.touch-btn')) as HTMLElement[];
        for (const el of buttons) {
          const style = window.getComputedStyle(el);
          if (style.display === 'none' || style.visibility === 'hidden') continue;
          const rect = el.getBoundingClientRect();
          if (rect.width <= 0 || rect.height <= 0) continue;
          if (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1) {
            out.push(`${el.textContent?.trim() ?? ''}(${el.scrollWidth}>${el.clientWidth})`);
          }
        }
        return out;
      });

    // 1. FHD 首页 Welcome Page：超大徽标与提示字标比例协调（?unlock_all=1 以便直接验收全 CO 与 2-3 剧场）
    await page.goto('/?unlock_all=1');
    await waitForFrames(page, 2, 120_000);
    await expect(page.getByTestId('welcome-screen')).toBeVisible();
    const emblemBox = await page.getByTestId('welcome-emblem').boundingBox();
    expect(emblemBox).not.toBeNull();
    expect(emblemBox!.width).toBeGreaterThanOrEqual(920);
    expect(await collectButtonOverflows()).toEqual([]);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'fhd-1920x1080-welcome.png') });

    // 2. FHD 遭遇战选将面板：双栏摊开手册 + 放大主副将及 12 将半身头像框
    await page.getByTestId('welcome-screen').dispatchEvent('click');
    await expect(page.getByTestId('title-skirmish-btn')).toBeVisible();
    await page.getByTestId('title-skirmish-btn').dispatchEvent('click');
    await expect(page.getByTestId('launcher-modal')).toBeVisible();
    await page.waitForTimeout(320);
    const slotAvatarBox = await page.locator('.launcher-slot-avatar-frame').first().boundingBox();
    const gridAvatarBox = await page.locator('.launcher-co-avatar-frame').first().boundingBox();
    expect(slotAvatarBox).not.toBeNull();
    expect(gridAvatarBox).not.toBeNull();
    // 44px / 34px 基准框在 FHD（--ui-scale >= 1.38）下同步放大
    expect(slotAvatarBox!.width).toBeGreaterThanOrEqual(58);
    expect(gridAvatarBox!.width).toBeGreaterThanOrEqual(45);
    expect(await collectButtonOverflows()).toEqual([]);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'fhd-1920x1080-launcher.png') });

    // 3. FHD 战役 2-3 双阶战情剧场：先验军情卷宗零溢出，再切入单侧高分辨率立绘对白框
    await page.getByTestId('launcher-tab-campaign').dispatchEvent('click');
    await expect(page.getByTestId('world-map-view')).toBeVisible();
    await page.getByTestId('campaign-view-toggle-btn').dispatchEvent('click');
    await page.getByTestId('start-campaign_2_3').dispatchEvent('click');
    await waitForFrames(page, 2, 120_000);
    await expect(page.getByTestId('story-theater-modal')).toBeVisible();
    await expect(page.getByTestId('briefing-dossier-panel')).toBeVisible();
    expect(await collectButtonOverflows()).toEqual([]);

    await page.getByTestId('briefing-enter-dialogue-btn').dispatchEvent('click');
    await page.waitForTimeout(300);
    await expect(page.locator('.story-portrait-slot')).toHaveCount(1);
    const theaterPortraitBox = await page.locator('.story-portrait-slot.is-speaking').boundingBox();
    expect(theaterPortraitBox).not.toBeNull();
    expect(theaterPortraitBox!.width).toBeGreaterThanOrEqual(240);
    expect(await collectButtonOverflows()).toEqual([]);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'fhd-1920x1080-story-theater.png') });

    // 4. FHD 对局 HUD：教学便签头像、实时要务清单与底角拍立得 CO 肖像同步放大
    await page.getByTestId('story-skip-btn').dispatchEvent('click');
    await expect(page.getByTestId('story-theater-modal')).toBeHidden();
    await expect(page.getByTestId('tutorial-sticky')).toBeVisible();
    await expect(page.getByTestId('mission-checklist')).toBeVisible();
    const stickyAvatarBox = await page.locator('.tutorial-sticky-avatar-frame').boundingBox();
    const polaroidBox = await page.locator('.polaroid-photo').first().boundingBox();
    expect(stickyAvatarBox).not.toBeNull();
    expect(polaroidBox).not.toBeNull();
    expect(stickyAvatarBox!.width).toBeGreaterThanOrEqual(90);
    expect(polaroidBox!.width).toBeGreaterThanOrEqual(105);
    expect(await collectButtonOverflows()).toEqual([]);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'fhd-1920x1080-match-hud.png') });

    expect(errors).toEqual([]);
  });

  test('fhd-1920x1080-tag-cutin', async ({ page }) => {
    test.setTimeout(180_000);
    const errors = trackPageErrors(page);
    await page.setViewportSize({ width: 1920, height: 1080 });

    // FHD Gainax 3:1 双重轰鸣必杀横幅
    await page.goto('/?map=rivet_outpost&autostart=1&unlock_all=1&co1=blaze&co2=ariel&e2e_m2b=tag');
    await waitForFrames(page, 6, 30000);
    await page.getByTestId('activate-tag-btn').click();
    await expect(page.getByTestId('power-cutin-banner')).toBeVisible();
    await expect(page.locator('.cutin-portrait-img.is-power-cutout')).toHaveCount(2);
    await expect(page.locator('.cutin-power-name')).toBeVisible();
    await page.waitForFunction(
      () => {
        const imgs = Array.from(document.querySelectorAll('.cutin-portrait-img')) as HTMLImageElement[];
        return imgs.length === 2 && imgs.every((img) => img.complete && img.naturalWidth > 0);
      },
      null,
      { polling: 30, timeout: 8000 }
    );
    const cutinStripBox = await page.locator('.cutin-strip').boundingBox();
    expect(cutinStripBox).not.toBeNull();
    expect(cutinStripBox!.height).toBeGreaterThanOrEqual(250);
    await page.evaluate(() => {
      for (const anim of document.getAnimations()) {
        try {
          anim.finish();
        } catch {
          // ignore finite/infinite animation errors
        }
      }
    });
    await waitForFrames(page, 2, 30000);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'fhd-1920x1080-cutin.png') });

    expect(errors).toEqual([]);
  });

  test('ux-turn-banner-ready-locator-and-elite-markers', async ({ page }) => {
    test.setTimeout(240_000);
    const errors = trackPageErrors(page);
    await page.setViewportSize({ width: 1280, height: 720 });

    const collectButtonOverflows = async (): Promise<string[]> =>
      page.evaluate(() => {
        const issues: string[] = [];
        for (const el of document.querySelectorAll('button, .building-ready-pill, .unit-pip')) {
          const rect = el.getBoundingClientRect();
          if (rect.width === 0 || rect.height === 0) continue;
          const style = window.getComputedStyle(el);
          if (style.display === 'none' || style.visibility === 'hidden') continue;
          if (el.scrollWidth - el.clientWidth > 2) {
            issues.push(`H(${el.textContent?.trim()}:${el.scrollWidth}>${el.clientWidth})`);
          }
          if (el.scrollHeight - el.clientHeight > 2) {
            issues.push(`V(${el.textContent?.trim()}:${el.scrollHeight}>${el.clientHeight})`);
          }
        }
        return issues;
      });

    // 1. 待命定位器（Tab 循环定位未行动单位 / 可征用建筑）+ 精英单位徽标（末日巨像）
    await page.goto('/?map=campaign_2_3&autostart=1&ai=1');
    await waitForFrames(page, 4, 45_000);
    if (await page.getByTestId('tutorial-sticky').isVisible()) {
      await page.getByTestId('dismiss-hint-btn').dispatchEvent('click');
    }
    const readyBtn = page.getByTestId('next-ready-btn');
    await expect(readyBtn).toBeVisible();
    await expect(readyBtn).toContainText('待命');
    await expect(readyBtn).toHaveClass(/faction-border-azure/);
    await expect(page.locator('.unit-pip.is-ready-pip.faction-azure').first()).toBeVisible();
    await expect(page.locator('.building-ready-pill').first()).toBeVisible();
    await expect(page.locator('[data-testid^="elite-badge-"]').first()).toContainText('精英');
    const firstInfo = await page.getByTestId('info-card').innerText();
    await page.keyboard.press('Tab');
    await waitForFrames(page, 4);
    const secondInfo = await page.getByTestId('info-card').innerText();
    expect(secondInfo).not.toEqual(firstInfo);
    expect(await collectButtonOverflows()).toEqual([]);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'ready-and-elite-markers-1280x720.png') });

    // 2. 回合切换折页横幅：结束回合进入敌方回合时游戏暂停（AI 不提前出手）& 延长动效展示 & 点击遮罩恢复推进至 Day 2
    await page.getByTestId('end-turn-btn').dispatchEvent('click');
    await expect(page.getByTestId('end-turn-btn')).toHaveText('确认结束?');
    await page.getByTestId('end-turn-btn').dispatchEvent('click');
    const toast = page.getByTestId('turn-toast');
    const backdrop = page.getByTestId('turn-pause-backdrop');
    await expect(toast).toContainText('煤烟辛迪加 行动', { timeout: 10_000 });
    await expect(backdrop).toBeVisible();
    const toastMeta = await page.evaluate(() => {
      const el = document.querySelector('[data-testid="turn-toast"]');
      if (!el) return null;
      return {
        bannerAttr: el.getAttribute('data-turn-banner'),
        text: el.textContent ?? '',
        pointerEvents: window.getComputedStyle(el).pointerEvents
      };
    });
    expect(toastMeta).not.toBeNull();
    expect(toastMeta!.bannerAttr).toBe('true');
    expect(toastMeta!.text).toContain('第 1 回合');
    expect(toastMeta!.text).toContain('煤烟辛迪加 行动');
    expect(toastMeta!.pointerEvents).toBe('auto');
    await waitForMoreFrames(page, 2);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'turn-transition-banner-1280x720.png') });

    await dismissTurnBannerIfVisible(page);
    if (await page.getByTestId('ai-skip-btn').isVisible()) {
      await page.getByTestId('ai-skip-btn').dispatchEvent('click');
    }
    await expect(page.locator('.match-top-left')).toContainText('Day 2', { timeout: 15_000 });
    await expect(page.locator('.match-top-left')).toContainText('蔚蓝同盟');

    expect(errors).toEqual([]);
  });

  test('m4-launcher-12co-unlocks-and-responsive', async ({ page }) => {
    test.setTimeout(180_000);
    const errors = trackPageErrors(page);
    await page.setViewportSize({ width: 1280, height: 720 });

    const collectButtonOverflows = async (): Promise<string[]> =>
      page.evaluate(() => {
        const issues: string[] = [];
        for (const el of document.querySelectorAll('button, .building-ready-pill, .unit-pip')) {
          const rect = el.getBoundingClientRect();
          if (rect.width === 0 || rect.height === 0) continue;
          const style = window.getComputedStyle(el);
          if (style.display === 'none' || style.visibility === 'hidden') continue;
          if (el.scrollWidth - el.clientWidth > 2) {
            issues.push(`H(${el.textContent?.trim()}:${el.scrollWidth}>${el.clientWidth})`);
          }
          if (el.scrollHeight - el.clientHeight > 2) {
            issues.push(`V(${el.textContent?.trim()}:${el.scrollHeight}>${el.clientHeight})`);
          }
        }
        return issues;
      });

    // 1. 2-3 通关前：隐藏爱芮尔（仅 11 张卡）、2-4 辛迪加三首脑锁定；1280x720 & 844x390 零溢出
    await page.goto('/?skip_welcome=1');
    await expect(page.getByTestId('title-skirmish-btn')).toBeVisible();
    await page.getByTestId('title-skirmish-btn').dispatchEvent('click');
    await expect(page.getByTestId('launcher-modal')).toBeVisible();
    await expect(page.locator('[data-testid^="pick-co-"]')).toHaveCount(11);
    await expect(page.getByTestId('pick-co-ariel')).toHaveCount(0);
    for (const vId of ['cinder', 'cog', 'zero']) {
      await expect(page.getByTestId(`pick-co-${vId}`)).toBeDisabled();
      await expect(page.getByTestId(`pick-co-${vId}`)).toContainText('2-4');
    }
    expect(await collectButtonOverflows()).toEqual([]);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'm4-launcher-12co-720p.png') });

    await page.setViewportSize({ width: 844, height: 390 });
    await page.waitForTimeout(160);
    expect(await collectButtonOverflows()).toEqual([]);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'm4-launcher-12co-mobile.png') });

    // 2. 通关 2-3 后：爱芮尔揭晓入列（恢复 12 位 CO），辛迪加三首脑仍标注 2-4 锁定
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.evaluate(() => {
      window.localStorage.setItem(
        'ironstack_campaign_v1',
        JSON.stringify({
          campaign_2_3: { bestScore: 292, bestRank: 'S', bestDays: 9 }
        })
      );
    });
    await page.goto('/?skip_welcome=1');
    await page.getByTestId('title-skirmish-btn').dispatchEvent('click');
    await expect(page.locator('[data-testid^="pick-co-"]')).toHaveCount(12);
    await expect(page.getByTestId('pick-co-ariel')).toBeEnabled();
    await expect(page.getByTestId('pick-co-cinder')).toBeDisabled();

    // 3. ?unlock_all=1 下可直接选辛迪加反派主副将
    await page.goto('/?skip_welcome=1&unlock_all=1');
    await page.getByTestId('title-skirmish-btn').dispatchEvent('click');
    await expect(page.getByTestId('pick-co-cinder')).toBeEnabled();
    await page.getByTestId('pick-co-cinder').dispatchEvent('click');
    await page.getByTestId('pick-co-cog').dispatchEvent('click');
    await expect(page.getByTestId('pick-co-cinder')).toHaveClass(/is-active/);
    await expect(page.getByTestId('pick-co-cog')).toHaveClass(/is-active/);

    expect(errors).toEqual([]);
  });

  test('m4-rail-boss-campaign-2-4-and-telegraph', async ({ page }) => {
    test.setTimeout(240_000);
    const errors = trackPageErrors(page);
    await page.setViewportSize({ width: 1280, height: 720 });

    const collectButtonOverflows = async (): Promise<string[]> =>
      page.evaluate(() => {
        const issues: string[] = [];
        for (const el of document.querySelectorAll('button, .building-ready-pill, .unit-pip')) {
          const rect = el.getBoundingClientRect();
          if (rect.width === 0 || rect.height === 0) continue;
          const style = window.getComputedStyle(el);
          if (style.display === 'none' || style.visibility === 'hidden') continue;
          if (el.scrollWidth - el.clientWidth > 2) {
            issues.push(`H(${el.textContent?.trim()}:${el.scrollWidth}>${el.clientWidth})`);
          }
          if (el.scrollHeight - el.clientHeight > 2) {
            issues.push(`V(${el.textContent?.trim()}:${el.scrollHeight}>${el.clientHeight})`);
          }
        }
        return issues;
      });

    // 战役 2-4 铁轨上的巨兽：开局 Boss 状态条、车厢投影徽标
    await page.goto('/?map=campaign_2_4&autostart=1&ai=1');
    await waitForFrames(page, 2, 60_000);
    if (await page.getByTestId('story-skip-btn').isVisible().catch(() => false)) {
      await page.getByTestId('story-skip-btn').dispatchEvent('click');
      await waitForFrames(page, 2, 45_000);
    }
    if (await page.getByTestId('tutorial-sticky').isVisible().catch(() => false)) {
      await page.getByTestId('dismiss-hint-btn').dispatchEvent('click');
    }

    const bossBar = page.getByTestId('boss-status-bar');
    await expect(bossBar).toBeVisible();
    await expect(bossBar).toContainText('雷鸣号');
    await expect(bossBar).toContainText('99');
    await expect(bossBar).toContainText('距站 16格');
    await expect(page.getByTestId('boss-part-hp-engine')).toBeVisible();
    await expect(page.getByTestId('boss-part-hp-boiler')).toBeVisible();
    await expect(page.getByTestId('boss-part-hp-turret')).toBeVisible();
    expect(await collectButtonOverflows()).toEqual([]);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'm4-campaign-2-4-day1.png') });

    // 结束 Day 1 回合 -> 显式等待 AI 横幅并通过 dispatchEvent 跳过 AI 回合 -> Day 2 显示红圈预警锁定
    await page.getByTestId('end-turn-btn').dispatchEvent('click');
    await expect(page.getByTestId('end-turn-btn')).toHaveText('确认结束?');
    await page.getByTestId('end-turn-btn').dispatchEvent('click');
    await expect(page.getByTestId('ai-turn-banner')).toBeVisible({ timeout: 15_000 });
    await dismissTurnBannerIfVisible(page);
    await page.getByTestId('ai-skip-btn').dispatchEvent('click');
    await expect(page.locator('.day-text')).toHaveText('Day 2', { timeout: 25_000 });
    await dismissTurnBannerIfVisible(page);
    if (await page.getByTestId('tutorial-sticky').isVisible().catch(() => false)) {
      await page.getByTestId('dismiss-hint-btn').dispatchEvent('click');
    }
    await expect(bossBar).toContainText('预警锁定', { timeout: 10_000 });
    await expect(page.getByTestId('boss-telegraph-badge')).toBeVisible();
    await waitForMoreFrames(page, 1, 60_000);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'm4-campaign-2-4-telegraph.png') });

    expect(errors).toEqual([]);
  });

  test('m4-rail-boss-mobile-844x390', async ({ page }) => {
    test.setTimeout(180_000);
    const errors = trackPageErrors(page);
    await page.setViewportSize({ width: 844, height: 390 });

    const collectButtonOverflows = async (): Promise<string[]> =>
      page.evaluate(() => {
        const issues: string[] = [];
        for (const el of document.querySelectorAll('button, .building-ready-pill, .unit-pip')) {
          const rect = el.getBoundingClientRect();
          if (rect.width === 0 || rect.height === 0) continue;
          const style = window.getComputedStyle(el);
          if (style.display === 'none' || style.visibility === 'hidden') continue;
          if (el.scrollWidth - el.clientWidth > 2) {
            issues.push(`H(${el.textContent?.trim()}:${el.scrollWidth}>${el.clientWidth})`);
          }
          if (el.scrollHeight - el.clientHeight > 2) {
            issues.push(`V(${el.textContent?.trim()}:${el.scrollHeight}>${el.clientHeight})`);
          }
        }
        return issues;
      });

    await page.goto('/?map=campaign_2_4&autostart=1&ai=1');
    await waitForFrames(page, 2, 60_000);
    if (await page.getByTestId('story-skip-btn').isVisible()) {
      await page.getByTestId('story-skip-btn').click();
      await waitForFrames(page, 2, 45_000);
    }
    if (await page.getByTestId('tutorial-sticky').isVisible()) {
      await page.getByTestId('dismiss-hint-btn').click();
    }

    await expect(page.getByTestId('boss-status-bar')).toBeVisible();
    expect(await collectButtonOverflows()).toEqual([]);
    const mobileTopOverlap = await page.evaluate(() => {
      const overlaps = (a: DOMRect, b: DOMRect): boolean =>
        a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
      const mid = document.querySelector('[data-testid="boss-status-bar"]')?.getBoundingClientRect();
      const left = document.querySelector('.match-top-left')?.getBoundingClientRect();
      const right = document.querySelector('.match-top-right')?.getBoundingClientRect();
      const ready = document.querySelector('[data-testid="next-ready-btn"]')?.getBoundingClientRect();
      if (!left || !mid || !right) return 'missing';
      if (overlaps(mid, left)) return `left-overlap`;
      if (overlaps(mid, right)) return `right-overlap`;
      if (ready && overlaps(mid, ready)) return `ready-overlap`;
      return 'ok';
    });
    expect(mobileTopOverlap).toBe('ok');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'm4-campaign-2-4-mobile.png') });

    expect(errors).toEqual([]);
  });

  test('world-narrative-map-archive-and-cutin', async ({ page }) => {
    test.setTimeout(300_000);
    const errors = trackPageErrors(page);
    await page.setViewportSize({ width: 1280, height: 720 });

    // 1. 1280x720 战情档案馆：未过 2-3 前爱芮尔严格显示普通首席战情秘书，零专属座驾/封存/白羽传令号与 zero 羁绊剧透
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto('/?skip_welcome=1&skip_interlude=1');
    await expect(page.getByTestId('title-archive-btn')).toBeVisible({ timeout: 30_000 });
    await page.getByTestId('title-archive-btn').click();
    await expect(page.getByTestId('archive-modal')).toBeVisible();

    const archiveCard = page.getByTestId('archive-card');
    const detail = page.getByTestId('archive-co-detail');
    await archiveCard.evaluate((el) => el.getAnimations().forEach((a) => a.finish()));
    const blazeCardBox = await archiveCard.boundingBox();
    const blazeDetailBox = await detail.boundingBox();
    expect(blazeCardBox).not.toBeNull();
    expect(blazeDetailBox).not.toBeNull();
    expect(blazeCardBox!.height).toBeGreaterThanOrEqual(600);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'archive-blaze-1280x720.png') });

    await page.getByTestId('archive-co-ariel').click();
    const arielCardBox = await archiveCard.boundingBox();
    const arielDetailBox = await detail.boundingBox();
    expect(arielCardBox).not.toBeNull();
    expect(arielDetailBox).not.toBeNull();
    expect(Math.abs(arielCardBox!.height - blazeCardBox!.height)).toBeLessThanOrEqual(1);
    expect(Math.abs(arielDetailBox!.height - blazeDetailBox!.height)).toBeLessThanOrEqual(1);

    await expect(detail).toContainText('首席战情秘书');
    await expect(detail).toContainText('联合司令部');
    await expect(detail).not.toContainText('白羽传令号');
    await expect(detail).not.toContainText('封存');
    await expect(detail).not.toContainText('折页参谋');
    await expect(page.getByTestId('archive-vehicle-box')).toHaveCount(0);
    await expect(page.getByTestId('archive-expr-default')).toBeEnabled();
    await expect(page.getByTestId('archive-expr-happy')).toBeDisabled();
    await expect(page.getByTestId('archive-expr-serious')).toBeDisabled();
    await expect(page.getByTestId('archive-expr-shocked')).toBeDisabled();
    await expect(page.getByTestId('archive-expr-power')).toBeDisabled();
    expect(await collectButtonOverflows(page)).toEqual([]);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'archive-1280x720.png') });

    await page.getByTestId('archive-tab-world').click();
    await expect(page.getByTestId('archive-modal')).toContainText('千折大陆编年纪要');
    await expect(page.getByTestId('archive-modal')).toContainText('大陆势力志');
    const worldCardBox = await archiveCard.boundingBox();
    expect(worldCardBox).not.toBeNull();
    expect(Math.abs(worldCardBox!.height - blazeCardBox!.height)).toBeLessThanOrEqual(1);

    await page.getByTestId('archive-tab-bonds').click();
    await expect(page.locator('[data-testid^="archive-bond-ariel-"]')).toHaveCount(0);
    await expect(page.locator('[data-testid^="archive-bond-"][data-testid$="-ariel"]')).toHaveCount(0);
    await expect(page.getByTestId('archive-modal')).not.toContainText('爱芮尔');
    const bondsCardBox = await archiveCard.boundingBox();
    expect(bondsCardBox).not.toBeNull();
    expect(Math.abs(bondsCardBox!.height - blazeCardBox!.height)).toBeLessThanOrEqual(1);
    await page.getByTestId('archive-close-btn').click();
    await expect(page.getByTestId('archive-modal')).toBeHidden();

    // 2. 1280x720 战役千折大陆战区图：0-1 解锁、2-4 锁定、[重温剧情] 有效
    await page.getByTestId('title-campaign-btn').click();
    await expect(page.getByTestId('launcher-modal')).toBeVisible();
    await expect(page.getByTestId('world-map-view')).toBeVisible();
    await expect(page.getByTestId('world-node-prologue_0_1')).toBeEnabled();
    await expect(page.getByTestId('world-node-campaign_2_4')).toBeDisabled();
    await expect(page.getByTestId('world-replay-btn')).toBeEnabled();
    await expect(page.getByTestId('world-deploy-btn')).toBeEnabled();
    expect(await collectButtonOverflows(page)).toEqual([]);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'world-map-1280x720.png') });

    await page.getByTestId('world-replay-btn').click();
    await expect(page.getByTestId('story-theater-modal')).toBeVisible();
    await expect(page.getByTestId('story-replay-badge')).toBeVisible();
    await expect(page.getByTestId('story-act-pill')).toContainText('序章 · 边界来信');
    await page.getByTestId('story-skip-btn').click();
    await expect(page.getByTestId('story-theater-modal')).toBeHidden();
    await expect(page.getByTestId('world-map-view')).toBeVisible();

    // 3. 390x844 竖屏强制横屏下战区图布局与抽屉按钮完全在视口内（无底部裁切）
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.locator('.viewport-shell')).toHaveClass(/is-forced-landscape/);
    await expect(page.getByTestId('world-map-view')).toBeVisible();

    for (const testId of ['campaign-view-toggle-btn', 'world-replay-btn', 'world-deploy-btn'] as const) {
      const box = await page.getByTestId(testId).boundingBox();
      expect(box).not.toBeNull();
      // 强制横屏下元素旋转 90°，boundingBox 宽高互换
      expect(Math.max(box!.width, box!.height)).toBeGreaterThanOrEqual(40);
      expect(Math.min(box!.width, box!.height)).toBeGreaterThanOrEqual(34);
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.y).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(390.5);
      expect(box!.y + box!.height).toBeLessThanOrEqual(844.5);
    }
    expect(await collectButtonOverflows(page)).toEqual([]);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'world-map-portrait-390x844.png') });

    // 4. 切回 1280x720 出击 0-1 验证战前卷宗切入单侧对白后的打字机（首击补全、次击翻页）
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.getByTestId('world-deploy-btn').click();
    await expect(page.getByTestId('story-theater-modal')).toBeVisible();
    await waitForMoreFrames(page, 1, 90_000);
    await expect(page.getByTestId('briefing-dossier-panel')).toBeVisible();
    await page.getByTestId('briefing-enter-dialogue-btn').click();
    await expect(page.locator('.story-portrait-slot')).toHaveCount(1);
    // 先确保第 1 句完全显影，再单步切入第 2 句，消除多余 CDP 往返延迟
    const line0Text = await page.getByTestId('story-dialogue-text').textContent();
    if (!line0Text?.includes('签收单得等这仗打完再递给你')) {
      await page.getByTestId('story-next-btn').dispatchEvent('click');
      await expect(page.getByTestId('story-dialogue-text')).toContainText('签收单得等这仗打完再递给你');
    }
    await page.getByTestId('story-next-btn').dispatchEvent('click');
    // 在浏览器同一帧检测到 2/6 尚在打字阶段（< 30 字）时立即点击补全，消除 CDP 往返延迟导致的显影竞态
    await page.waitForFunction(
      () => {
        const step = document.querySelector('.story-step-count')?.textContent?.trim();
        const len = document.querySelector('[data-testid="story-dialogue-text"]')?.textContent?.length ?? 999;
        if (step === '2/6' && len < 30) {
          document.querySelector<HTMLElement>('[data-testid="story-next-btn"]')?.click();
          return true;
        }
        return false;
      },
      null,
      { polling: 16, timeout: 5000 }
    );
    await expect(page.locator('.story-step-count')).toHaveText('2/6');
    await expect(page.getByTestId('story-dialogue-text')).toContainText('正面热个身');
    expect(await collectButtonOverflows(page)).toEqual([]);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'story-theater-1280x720.png') });
    // 第二次点击：推进到 3/6
    await page.getByTestId('story-next-btn').dispatchEvent('click');
    await expect(page.locator('.story-step-count')).toHaveText('3/6');
    await page.getByTestId('story-skip-btn').click();
    await expect(page.getByTestId('story-theater-modal')).toBeHidden();

    // 5. 1280x720 全屏斜切必杀横幅（power-cutin-banner）全屏铺满与点击关闭验证
    await page.goto('/?map=rivet_outpost&autostart=1&co1=blaze&co2=noah&e2e_m2b=tag');
    await waitForFrames(page, 1, 90_000);
    await page.getByTestId('activate-tag-btn').click();
    const banner = page.getByTestId('power-cutin-banner');
    await expect(banner).toBeVisible();
    const bannerBox = await banner.boundingBox();
    expect(bannerBox).not.toBeNull();
    expect(bannerBox!.x).toBeLessThanOrEqual(1);
    expect(bannerBox!.y).toBeLessThanOrEqual(1);
    expect(bannerBox!.width).toBeGreaterThanOrEqual(1278);
    expect(bannerBox!.height).toBeGreaterThanOrEqual(718);
    await expect(page.locator('.cutin-stage.is-hero-stage')).toBeVisible();
    await expect(page.locator('.cutin-strip')).toBeVisible();
    await expect(page.locator('.cutin-portrait-img.is-power-cutout')).toHaveCount(2);
    await expect(page.locator('.cutin-power-name')).toBeVisible();
    await page.waitForFunction(
      () => {
        const imgs = Array.from(document.querySelectorAll('.cutin-portrait-img')) as HTMLImageElement[];
        return imgs.length === 2 && imgs.every((img) => img.complete && img.naturalWidth > 0);
      },
      null,
      { polling: 30, timeout: 8000 }
    );
    await page.evaluate(() => {
      for (const anim of document.getAnimations()) {
        try {
          anim.finish();
        } catch {
          // ignore infinite background animations
        }
      }
    });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'power-cutin-1280x720.png') });
    await banner.click();
    await expect(banner).toBeHidden();

    expect(errors).toEqual([]);
  });

  test('prologue-storybook-auto-idle-and-manual-navigation', async ({ page }) => {
    const errors = trackPageErrors(page);
    const collectButtonOverflows = async () =>
      page.evaluate(() => {
        const out: string[] = [];
        const buttons = document.querySelectorAll<HTMLElement>('.touch-btn');
        for (const el of buttons) {
          const rect = el.getBoundingClientRect();
          if (rect.width <= 0 || rect.height <= 0) continue;
          if (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1) {
            out.push(`${el.textContent?.trim() ?? ''}(${el.scrollWidth}>${el.clientWidth})`);
          }
        }
        return out;
      });

    const settlePrologueAnimations = async () => {
      await page.evaluate(() => {
        for (const el of document.querySelectorAll('.prologue-body, .prologue-cutout-card')) {
          for (const anim of el.getAnimations()) {
            try {
              anim.finish();
            } catch {
              // ignore finished/cancelled animations
            }
          }
        }
      });
      await page.waitForFunction(
        () => {
          const body = document.querySelector('.prologue-body');
          return Boolean(body && Number(window.getComputedStyle(body).opacity) >= 0.99);
        },
        null,
        { polling: 30, timeout: 3000 }
      );
    };

    // 1. 欢迎页静止等待 900ms 自动触发前情提要（1280x720）
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/?prologue_idle_ms=900');
    await expect(page.getByTestId('welcome-screen')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId('welcome-prologue-btn')).toBeVisible();

    const modal = page.getByTestId('prologue-modal');
    await expect(modal).toBeVisible({ timeout: 15_000 });
    await page.getByTestId('prologue-pause-btn').dispatchEvent('click');
    await expect(page.getByTestId('prologue-pause-btn')).toHaveText('继续');
    await expect(page.getByTestId('prologue-era-timeline')).toBeVisible();
    await expect(page.getByTestId('prologue-page-counter')).toHaveText('1 / 9');
    await expect(page.getByTestId('prologue-slide-static_calamity')).toBeVisible();

    await page.waitForFunction(
      () => {
        const img = document.querySelector<HTMLImageElement>('.prologue-plate-img');
        return Boolean(img && img.complete && img.naturalWidth > 0);
      },
      null,
      { polling: 30, timeout: 10_000 }
    );
    await settlePrologueAnimations();
    expect(await collectButtonOverflows()).toEqual([]);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'prologue-world-slide-1280x720.png') });

    // 2. 跳转第 4 页「绯红联邦」：校验全景绘本插画、折纸版图、立牌及双 CO 头像加载
    await page.getByTestId('prologue-dot-3').dispatchEvent('click');
    await expect(page.getByTestId('prologue-page-counter')).toHaveText('4 / 9');
    await expect(page.getByTestId('prologue-slide-faction_crimson')).toBeVisible();
    await page.waitForFunction(
      () => {
        const panorama = document.querySelector<HTMLImageElement>('.prologue-panorama-img');
        const cutoutsAndCos = Array.from(
          document.querySelectorAll<HTMLImageElement>(
            '.prologue-cutout-img, .prologue-co-portrait'
          )
        );
        return (
          Boolean(panorama && panorama.complete && panorama.naturalWidth > 0) &&
          cutoutsAndCos.length >= 4 &&
          cutoutsAndCos.every((img) => img.complete && img.naturalWidth > 0)
        );
      },
      null,
      { polling: 30, timeout: 10_000 }
    );
    await settlePrologueAnimations();
    expect(await collectButtonOverflows()).toEqual([]);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'prologue-faction-crimson-1280x720.png') });

    // 3. 跳转第 8 页「煤烟辛迪加」：校验零号总裁“绝密”剪影印章
    await page.getByTestId('prologue-dot-7').dispatchEvent('click');
    await expect(page.getByTestId('prologue-page-counter')).toHaveText('8 / 9');
    await expect(page.getByTestId('prologue-slide-faction_soot')).toBeVisible();
    await expect(page.getByTestId('prologue-classified-stamp')).toHaveText('绝密');
    await expect(page.getByTestId('prologue-slide-faction_soot')).toContainText('代号·零');
    await page.waitForFunction(
      () => {
        const panorama = document.querySelector<HTMLImageElement>('.prologue-panorama-img');
        const cutoutsAndCos = Array.from(
          document.querySelectorAll<HTMLImageElement>(
            '.prologue-cutout-img, .prologue-co-portrait'
          )
        );
        return (
          Boolean(panorama && panorama.complete && panorama.naturalWidth > 0) &&
          cutoutsAndCos.length >= 5 &&
          cutoutsAndCos.every((img) => img.complete && img.naturalWidth > 0)
        );
      },
      null,
      { polling: 30, timeout: 10_000 }
    );
    await settlePrologueAnimations();
    expect(await collectButtonOverflows()).toEqual([]);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'prologue-faction-soot-1280x720.png') });

    // 4. 跳转第 9 页卷尾总览：校验拉幕插画、三大分流按钮与 1280x720 终幕截屏
    await page.getByTestId('prologue-dot-8').dispatchEvent('click');
    await expect(page.getByTestId('prologue-page-counter')).toHaveText('9 / 9');
    await expect(page.getByTestId('prologue-slide-volume_one_finale')).toBeVisible();
    await page.waitForFunction(
      () => {
        const img = document.querySelector<HTMLImageElement>('.prologue-finale-plate-img');
        return Boolean(img && img.complete && img.naturalWidth > 0);
      },
      null,
      { polling: 30, timeout: 10_000 }
    );
    await expect(page.getByTestId('prologue-deploy-btn')).toBeVisible();
    await expect(page.getByTestId('prologue-archive-btn')).toBeVisible();
    await expect(page.getByTestId('prologue-finish-btn')).toBeVisible();
    await settlePrologueAnimations();
    expect(await collectButtonOverflows()).toEqual([]);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'prologue-finale-1280x720.png') });

    // 5. 点击跳过退回欢迎页，再进主菜单点击「前情提要」验证手动入口
    await page.getByTestId('prologue-skip-btn').dispatchEvent('click');
    await expect(modal).toBeHidden();
    await expect(page.getByTestId('welcome-screen')).toBeVisible();

    await page.getByTestId('welcome-screen').dispatchEvent('click');
    await expect(page.getByTestId('title-prologue-btn')).toBeVisible();
    expect(await collectButtonOverflows()).toEqual([]);

    await page.getByTestId('title-prologue-btn').dispatchEvent('click');
    await expect(modal).toBeVisible();
    await expect(page.getByTestId('prologue-pause-btn')).toHaveText('暂停');
    await page.getByTestId('prologue-pause-btn').dispatchEvent('click');
    await expect(page.getByTestId('prologue-pause-btn')).toHaveText('继续');
    await page.getByTestId('prologue-dot-0').dispatchEvent('click');
    await expect(page.getByTestId('prologue-page-counter')).toHaveText('1 / 9');

    // 6. 移动横屏 844x390 与竖屏强制横屏 390x844 零按钮溢出验证，并从第 9 页分流打开战情档案馆
    await page.setViewportSize({ width: 844, height: 390 });
    expect(await collectButtonOverflows()).toEqual([]);
    await page.getByTestId('prologue-dot-7').dispatchEvent('click');
    expect(await collectButtonOverflows()).toEqual([]);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => window.dispatchEvent(new Event('resize')));
    await expect(page.locator('.viewport-shell')).toHaveClass(/is-forced-landscape/);
    await expect(modal).toBeVisible();
    expect(await collectButtonOverflows()).toEqual([]);

    await page.setViewportSize({ width: 1280, height: 720 });
    await page.getByTestId('prologue-dot-8').dispatchEvent('click');
    await expect(page.getByTestId('prologue-archive-btn')).toBeVisible();
    await page.getByTestId('prologue-archive-btn').dispatchEvent('click');
    await expect(modal).toBeHidden();
    await expect(page.getByTestId('archive-modal')).toBeVisible();
    await page.getByTestId('archive-close-btn').dispatchEvent('click');
    await expect(page.getByTestId('archive-modal')).toBeHidden();
    await expect(page.getByTestId('title-prologue-btn')).toBeVisible();
    expect(await collectButtonOverflows()).toEqual([]);

    expect(errors).toEqual([]);
  });

  test('interlude-i0-and-choice-flow', async ({ page }) => {
    test.setTimeout(240_000);
    const errors = trackPageErrors(page);
    await page.setViewportSize({ width: 1280, height: 720 });

    await page.addInitScript(() => {
      try {
        window.localStorage.removeItem('fold-tactics.interludes.seen');
        window.localStorage.removeItem('fold-tactics.interludes.choices');
      } catch {
        // ignore
      }
    });

    await page.goto('/?skip_welcome=1');
    await expect(page.getByTestId('title-campaign-btn')).toBeVisible({ timeout: 30_000 });
    // 战役模式默认先进入未观看的前置幕间剧情，跳过/完成后进入备战菜单（world-map-view）
    await page.getByTestId('title-campaign-btn').click();

    await expect(page.getByTestId('interlude-modal')).toBeVisible();
    await expect(page.getByTestId('interlude-backdrop-command_tent')).toBeVisible();
    expect(await collectButtonOverflows(page)).toEqual([]);

    for (let safety = 0; safety < 14; safety++) {
      const teaBtn = page.getByTestId('interlude-choice-tea');
      if (await teaBtn.isVisible().catch(() => false)) {
        break;
      }
      await page.getByTestId('interlude-next-btn').click();
      await page.waitForTimeout(30);
    }

    await expect(page.getByTestId('interlude-choice-tea')).toBeVisible();
    await expect(page.getByTestId('interlude-next-btn')).toBeDisabled();
    await page.getByTestId('interlude-choice-tea').click();
    await expect(page.getByTestId('interlude-next-btn')).toBeEnabled();
    await expect(page.getByTestId('interlude-text')).toContainText('茶杯底下压着我用铅笔标好的要点摘要');

    await page.getByTestId('interlude-backlog-btn').click();
    await expect(page.getByTestId('interlude-backlog-drawer')).toBeVisible();
    await page.getByTestId('interlude-backlog-btn').click();
    await expect(page.getByTestId('interlude-backlog-drawer')).toBeHidden();

    // 切到下一拍立绘对白，截图验收放大剪纸立绘与幕间舞台排版
    await page.getByTestId('interlude-next-btn').click();
    await page.waitForTimeout(300);
    const hasPortrait = (await page.locator('.interlude-portrait-stage .story-portrait-slot').count()) > 0;
    if (!hasPortrait) {
      await page.getByTestId('interlude-next-btn').click();
      await page.waitForTimeout(300);
    }
    expect(await collectButtonOverflows(page)).toEqual([]);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'interlude-i0-1280x720.png') });

    // 跳过幕间 -> 进入战役备战菜单（world-map-view），点击出击进入 0-1 战前卷宗（story-theater-modal）
    await page.getByTestId('interlude-skip-btn').click();
    await expect(page.getByTestId('interlude-modal')).toBeHidden();
    await expect(page.getByTestId('world-map-view')).toBeVisible();
    await page.getByTestId('world-deploy-btn').click();
    await expect(page.getByTestId('story-theater-modal')).toBeVisible();

    const stored = await page.evaluate(() => ({
      seen: JSON.parse(window.localStorage.getItem('fold-tactics.interludes.seen') ?? '[]'),
      choices: JSON.parse(window.localStorage.getItem('fold-tactics.interludes.choices') ?? '{}')
    }));
    expect(stored.seen).toContain('interlude_0');
    expect(stored.choices.interlude_0).toBe('tea');

    // 跳过卷宗 -> 从选关再次点击 0-1 不再自动弹出 I0，直达 0-1 战前卷宗
    await page.getByTestId('story-skip-btn').click();
    await expect(page.getByTestId('story-theater-modal')).toBeHidden();
    await page.getByTestId('settings-btn').click();
    await expect(page.getByTestId('settings-drawer')).toBeVisible();
    await page.getByTestId('settings-drawer').getByRole('button', { name: '选关', exact: true }).click();
    await page.getByTestId('launcher-tab-campaign').click();
    await page.getByTestId('campaign-view-toggle-btn').click();
    await page.getByTestId('start-prologue_0_1').click();

    await expect(page.getByTestId('interlude-modal')).toBeHidden();
    await expect(page.getByTestId('story-theater-modal')).toBeVisible();

    expect(errors).toEqual([]);
  });

  test('m5-qol-autosave-undo-danger-codex-settings', async ({ page }) => {
    test.setTimeout(240_000);
    const errors = trackPageErrors(page);
    await page.setViewportSize({ width: 1280, height: 720 });

    // 1. 直接进入遭遇战：校验撤回/威胁/克制按钮、威胁圈开关与无溢流
    await page.goto('/?map=rivet_outpost&autostart=1&skip_interlude=1');
    await waitForFrames(page, 4, 60_000);
    await expect(page.getByTestId('undo-btn')).toBeDisabled();
    await expect(page.getByTestId('danger-zone-btn')).toBeVisible();
    await expect(page.getByTestId('codex-btn')).toBeVisible();

    // 开启全局敌军威胁范围
    await page.getByTestId('danger-zone-btn').dispatchEvent('click');
    await expect(page.getByTestId('danger-zone-btn')).toHaveClass(/is-danger-active/);
    await waitForMoreFrames(page, 2, 30_000);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'm5-danger-zone-1280x720.png') });

    // 2. 打开兵种克制与地形速查折页，切换两页并截图
    await page.getByTestId('codex-btn').dispatchEvent('click');
    await expect(page.getByTestId('tactical-codex-modal')).toBeVisible();
    await expect(page.getByTestId('codex-unit-summary')).toContainText('LT');
    expect(await collectButtonOverflows(page)).toEqual([]);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'm5-codex-1280x720.png') });
    await page.getByTestId('codex-tab-terrain').click();
    await expect(page.locator('.codex-terrain-table')).toBeVisible();
    await page.getByTestId('codex-close-btn').click();
    await expect(page.getByTestId('tactical-codex-modal')).toBeHidden();

    // 3. 设置抽屉：校验独立 BGM/SFX 滑块与画质档位持久化
    await page.getByTestId('settings-btn').dispatchEvent('click');
    await expect(page.getByTestId('settings-drawer')).toBeVisible();
    await expect(page.getByTestId('bgm-volume-slider')).toBeVisible();
    await expect(page.getByTestId('sfx-volume-slider')).toBeVisible();
    await page.getByTestId('quality-standard-btn').click();
    await page.getByTestId('bgm-volume-slider').fill('40');
    await page.getByTestId('sfx-volume-slider').fill('60');
    await page.waitForTimeout(150);

    const savedPrefsAndSession = await page.evaluate(() => ({
      prefs: JSON.parse(window.localStorage.getItem('fold-tactics.prefs.v1') ?? '{}'),
      session: JSON.parse(window.localStorage.getItem('fold-tactics.match-session.v1') ?? 'null')
    }));
    expect(savedPrefsAndSession.prefs.qualityPreset).toBe('standard');
    expect(savedPrefsAndSession.session).not.toBeNull();
    expect(savedPrefsAndSession.session.mapId).toBe('rivet_outpost');

    // 4. 刷新回到标题菜单 -> 显示「继续战局」按钮 -> 点击后无损恢复对局
    await page.goto('/?skip_welcome=1&prologue_idle_ms=0');
    await waitForFrames(page, 2, 60_000);
    await expect(page.getByTestId('title-resume-btn')).toBeVisible();
    expect(await collectButtonOverflows(page)).toEqual([]);
    await page.getByTestId('title-resume-btn').click();
    await waitForFrames(page, 2, 60_000);
    await expect(page.getByTestId('end-turn-btn')).toBeVisible();

    expect(errors).toEqual([]);
  });

  test('m6-i18n-english-switch-and-zero-overflow', async ({ page }) => {
    test.setTimeout(240_000);
    const errors = trackPageErrors(page);
    await page.setViewportSize({ width: 1280, height: 720 });

    // 1. URL ?lang=en 启动进入英文主菜单，校验按钮英文文案与零溢流
    await page.goto('/?skip_welcome=1&prologue_idle_ms=0&lang=en');
    await waitForFrames(page, 2, 60_000);
    await expect(page.getByTestId('title-campaign-btn')).toContainText('Campaign');
    await expect(page.getByTestId('title-skirmish-btn')).toContainText('Skirmish');
    await expect(page.getByTestId('title-lang-btn')).toHaveText('中文');
    expect(await collectButtonOverflows(page)).toEqual([]);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'm6-en-title-1280x720.png') });

    // 2. 打开英文遭遇战选关面板，校验 CO / 地图名与零溢流
    await page.getByTestId('title-skirmish-btn').click();
    await expect(page.getByTestId('launcher-modal')).toBeVisible();
    await expect(page.getByTestId('launcher-tab-skirmish')).toHaveText('Skirmish');
    await expect(page.getByTestId('start-rivet_outpost')).toContainText('Rivet Outpost');
    expect(await collectButtonOverflows(page)).toEqual([]);

    // 3. 进入对局 -> 校验英文 HUD、设置抽屉、克制矩阵零溢流，并在线切回中文再切回英文
    await page.getByTestId('start-rivet_outpost').click();
    await waitForFrames(page, 3, 60_000);
    await expect(page.getByTestId('end-turn-btn')).toHaveText('End Turn');
    await expect(page.getByTestId('undo-btn')).toContainText('Undo');
    await expect(page.getByTestId('danger-zone-btn')).toContainText('Threat');
    expect(await collectButtonOverflows(page)).toEqual([]);

    await page.getByTestId('settings-btn').dispatchEvent('click');
    await expect(page.getByTestId('settings-drawer')).toBeVisible();
    await expect(page.getByTestId('lang-en-btn')).toHaveClass(/is-active/);
    expect(await collectButtonOverflows(page)).toEqual([]);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'm6-en-match-hud-1280x720.png') });

    // 切换中文后即时重绘，再切回英文
    await page.getByTestId('lang-zh-btn').click();
    await expect(page.getByTestId('end-turn-btn')).toHaveText('结束回合');
    await page.getByTestId('lang-en-btn').click();
    await expect(page.getByTestId('end-turn-btn')).toHaveText('End Turn');

    // 打开英文克制折页校验零溢流
    await page.getByTestId('codex-btn').dispatchEvent('click');
    await expect(page.getByTestId('tactical-codex-modal')).toBeVisible();
    await expect(page.getByTestId('codex-unit-summary')).toContainText('Light Tank');
    expect(await collectButtonOverflows(page)).toEqual([]);

    expect(errors).toEqual([]);
  });

  test('m6-interlude-backdrops-replay-and-combat-cutaway', async ({ page }) => {
    test.setTimeout(300_000);
    const errors = trackPageErrors(page);
    await page.setViewportSize({ width: 1280, height: 720 });

    // 1. 点击战役模式默认先进入 I0 幕间，验证水彩折纸 .webp 底图真实加载、选择红茶写入 choices 并截图，随后跳过进入备战世界地图
    await page.goto('/?skip_welcome=1&prologue_idle_ms=0&instant_story=1&hold_cutaway=1');
    await waitForFrames(page, 2, 60_000);
    await page.getByTestId('title-campaign-btn').click();
    await expect(page.getByTestId('interlude-modal')).toBeVisible({ timeout: 15_000 });
    const backdropImg = page.getByTestId('interlude-backdrop-img-command_tent');
    await expect(backdropImg).toBeVisible();
    await expect
      .poll(async () => backdropImg.evaluate((el) => (el as HTMLImageElement).naturalWidth), {
        timeout: 15_000
      })
      .toBeGreaterThanOrEqual(1000);
    await page.waitForTimeout(260);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'm6-interlude-i0-backdrop-1280x720.png') });

    // 推进至抉择拍并选择「端起热红茶先润润嗓子」
    for (let step = 0; step < 12; step++) {
      if (await page.getByTestId('interlude-choice-tea').isVisible().catch(() => false)) {
        break;
      }
      await page.getByTestId('interlude-next-btn').click();
      await page.waitForTimeout(80);
    }
    await expect(page.getByTestId('interlude-choice-tea')).toBeVisible();
    await page.getByTestId('interlude-choice-tea').click();
    const savedChoices = await page.evaluate(() =>
      JSON.parse(window.localStorage.getItem('fold-tactics.interludes.choices') ?? '{}')
    );
    expect(savedChoices.interlude_0).toBe('tea');

    // 跳过幕间后进入备战世界地图，验证 I0 折页书签可见再出击 0-1
    await page.getByTestId('interlude-skip-btn').click();
    await expect(page.getByTestId('interlude-modal')).toBeHidden();
    await expect(page.getByTestId('world-map-view')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId('world-interlude-bookmark-interlude_0')).toBeVisible();
    await expect(page.getByTestId('world-drawer-interlude-btn')).toBeVisible();
    expect(await collectButtonOverflows(page)).toEqual([]);

    // 出击 0-1 进入实战棋盘
    await page.getByTestId('world-deploy-btn').click();
    await waitForFrames(page, 2, 60_000);
    if (await page.getByTestId('story-skip-btn').isVisible().catch(() => false)) {
      await page.getByTestId('story-skip-btn').dispatchEvent('click');
      await waitForFrames(page, 2, 45_000);
    }
    if (await page.getByTestId('tutorial-sticky').isVisible().catch(() => false)) {
      await page.getByTestId('dismiss-hint-btn').dispatchEvent('click');
    }

    // 2. 设置抽屉确认「交战特写」开关默认开启且可切关/重开
    const gotItBtn = page.getByRole('button', { name: '知道了' });
    if (await gotItBtn.isVisible().catch(() => false)) {
      await gotItBtn.click();
    }
    await page.getByTestId('settings-btn').dispatchEvent('click');
    await expect(page.getByTestId('battle-anim-player_only-btn')).toHaveClass(/is-active/);
    // 切换战斗画面为「关」，验证常规地图演出底边战报条开关与渲染
    await page.getByTestId('battle-anim-off-btn').click();
    await expect(page.getByTestId('battle-anim-off-btn')).toHaveClass(/is-active/);
    await expect(page.getByTestId('combat-cutaway-toggle-btn')).toBeVisible();
    await expect(page.getByTestId('combat-cutaway-toggle-btn')).toHaveClass(/is-active/);
    await page.getByTestId('combat-cutaway-toggle-btn').click();
    await expect(page.getByTestId('combat-cutaway-toggle-btn')).not.toHaveClass(/is-active/);
    await page.getByTestId('combat-cutaway-toggle-btn').click();
    await expect(page.getByTestId('combat-cutaway-toggle-btn')).toHaveClass(/is-active/);
    await page.getByTestId('settings-btn').dispatchEvent('click');

    // 3. 实战开火（0-1 我方 LT (2,4) 沿道路开至桥头 (5,4) 并攻击 (6,4) 敌方 SCT）触发战地手账交战特写框并截图
    await waitForMoreFrames(page, 4, 30_000);
    if (await gotItBtn.isVisible().catch(() => false)) {
      await gotItBtn.click();
    }
    const ltPt = await projectTile(page, 2, 4, 6);
    await page.mouse.click(ltPt.x, ltPt.y);
    await expect(page.getByTestId('info-card')).toContainText('轻型巡洋坦', { timeout: 10_000 });
    await waitForMoreFrames(page, 4, 30_000);
    const bridgePt = await projectTile(page, 5, 4, 12);
    await page.mouse.click(bridgePt.x, bridgePt.y);
    await expect(page.getByTestId('action-menu')).toBeVisible({ timeout: 10_000 });
    await page.locator('[data-testid="action-menu"] button.is-danger').click();
    await waitForMoreFrames(page, 2, 30_000);
    const sctPt = await projectTile(page, 6, 4, 6);
    await page.mouse.click(sctPt.x, sctPt.y);

    const cutaway = page.getByTestId('combat-cutaway-overlay');
    await expect(cutaway).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId('combat-damage-badge')).toBeVisible({ timeout: 20_000 });
    await waitForMoreFrames(page, 2, 30_000);
    await page.waitForTimeout(240);
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'm6-combat-cutaway-1280x720.png')
    });
    await expect(cutaway).toBeVisible();

    // 4. 回到主菜单打开战情档案馆：校验「幕间手记」分栏重温 & 羁绊手账记忆彩蛋
    await page.goto('/?skip_welcome=1&prologue_idle_ms=0&instant_story=1');
    await expect(page.getByTestId('title-archive-btn')).toBeVisible({ timeout: 30_000 });
    await page.getByTestId('title-archive-btn').click();
    await expect(page.getByTestId('archive-modal')).toBeVisible();

    await page.getByTestId('archive-tab-interludes').click();
    await expect(page.getByTestId('archive-tab-interludes')).toHaveClass(/is-active/);
    await expect(page.getByTestId('archive-interludes-panel')).toBeVisible();
    await expect(page.getByTestId('archive-interlude-choice-interlude_0')).toContainText('端起热红茶');
    const i0Thumb = page.getByTestId('archive-interlude-thumb-interlude_0');
    await expect(i0Thumb).toBeVisible();
    await expect
      .poll(async () => i0Thumb.evaluate((el) => (el as HTMLImageElement).naturalWidth), {
        timeout: 10_000
      })
      .toBeGreaterThanOrEqual(1000);
    await page.waitForTimeout(160);
    expect(await collectButtonOverflows(page)).toEqual([]);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'm6-archive-interludes-1280x720.png') });

    // 点击翻阅手记重温 I0 并关闭回到档案室
    await page.getByTestId('archive-replay-interlude_0').click();
    await expect(page.getByTestId('interlude-modal')).toBeVisible();
    await page.getByTestId('interlude-skip-btn').click();
    await expect(page.getByTestId('interlude-modal')).toBeHidden();
    await expect(page.getByTestId('archive-modal')).toBeVisible();

    // 切到羁绊手账，展开「布雷兹 × 多莉」小剧场并验证 I0 红茶选择彩蛋命中
    await page.getByTestId('archive-tab-bonds').click();
    await expect(page.getByTestId('archive-skit-echo-blaze-dolly')).toBeVisible();
    await page.getByTestId('archive-skit-toggle-blaze-dolly').click();
    await expect(page.getByTestId('archive-skit-lines-blaze-dolly')).toContainText('大吉岭热茶');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'm6-archive-bond-skit-1280x720.png') });

    expect(errors).toEqual([]);
  });

  test('r1-warroom-custom-rules-puzzles-and-replays', async ({ page }) => {
    test.setTimeout(180_000);
    const errors = trackPageErrors(page);
    await page.setViewportSize({ width: 1280, height: 720 });

    await page.goto('/?map=rivet_outpost');
    await expect(page.getByTestId('launcher-modal')).toBeVisible();

    // 1. 三档难度切换 + 16 张战情室地图 + 自定义规则面板
    await expect(page.getByTestId('launcher-difficulty-group')).toBeVisible();
    await page.getByTestId('difficulty-commander').dispatchEvent('click');
    await expect(page.getByTestId('difficulty-commander')).toHaveClass(/is-active/);
    await page.getByTestId('difficulty-standard').dispatchEvent('click');

    await expect(page.getByTestId('start-amber_canal')).toBeVisible();
    await expect(page.getByTestId('start-thunder_mesa')).toBeVisible();
    await page.getByTestId('custom-rules-toggle-btn').dispatchEvent('click');
    await expect(page.getByTestId('custom-rules-body')).toBeVisible();
    await page.getByTestId('rule-toggle-zero-luck').dispatchEvent('click');
    await page.getByTestId('rule-ban-LEV').dispatchEvent('click');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'r1-skirmish-rules-1280x720.png') });

    // 2. 战役世界地图荣誉挑战章抽屉
    await page.getByTestId('launcher-tab-campaign').dispatchEvent('click');
    await expect(page.getByTestId('launcher-tab-campaign')).toHaveClass(/is-active/);
    await expect(page.getByTestId('world-map-view')).toBeVisible();
    await expect(page.getByTestId('world-drawer-bonus-stamp')).toBeVisible();
    await expect
      .poll(
        async () =>
          page.locator('.world-drawer-co-img').evaluateAll((imgs) =>
            imgs.length >= 2 &&
            imgs.every((el) => {
              const img = el as HTMLImageElement;
              return img.complete && img.naturalWidth > 0;
            })
          ),
        { timeout: 10_000 }
      )
      .toBe(true);
    await page.waitForTimeout(120);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'r1-world-bonus-1280x720.png') });

    // 3. 录像回放机空态 & 20 关折页残局选择面板
    await page.getByTestId('launcher-tab-replays').dispatchEvent('click');
    await expect(page.getByTestId('replay-theater-panel')).toBeVisible();
    await page.getByTestId('launcher-tab-puzzles').dispatchEvent('click');
    await expect(page.getByTestId('launcher-tab-puzzles')).toHaveClass(/is-active/);
    await expect(page.getByTestId('puzzle-picker-panel')).toBeVisible();
    await expect(page.getByTestId('puzzle-solved-counter')).toContainText('0 / 20');
    await expect(page.getByTestId('start-puzzle_01')).toBeVisible();
    await expect(page.getByTestId('start-puzzle_20')).toBeVisible();
    await page.waitForTimeout(180);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'r1-puzzles-1280x720.png') });

    // 4. 启动 P01 残局并验证 0 幸运任务便签可见
    await page.getByTestId('start-puzzle_01').dispatchEvent('click');
    await waitForFrames(page, 2, 60_000);
    await expect(page.getByTestId('puzzle-hud-objective')).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'r1-puzzle-play-1280x720.png') });

    expect(errors).toEqual([]);
  });

  test('r2-english-volume1-narrative-zero-cjk-and-zero-overflow', async ({ page }) => {
    test.setTimeout(180_000);
    const errors = trackPageErrors(page);
    await page.setViewportSize({ width: 1280, height: 720 });

    const assertZeroCjkAndNoOverflow = async (scopeSelector: string) => {
      const check = await page.evaluate((sel) => {
        const root = document.querySelector<HTMLElement>(sel);
        const rawText = root?.innerText ?? '';
        const cjkMatches = rawText.match(/[\u4e00-\u9fff]+/g) ?? [];
        const overflows: string[] = [];
        const buttons = (root ?? document).querySelectorAll<HTMLElement>('.touch-btn');
        for (const el of buttons) {
          const rect = el.getBoundingClientRect();
          if (rect.width <= 0 || rect.height <= 0) continue;
          if (el.scrollWidth > el.clientWidth + 2 || el.scrollHeight > el.clientHeight + 2) {
            overflows.push(
              `${el.textContent?.trim().slice(0, 28) ?? ''}(W:${el.scrollWidth}>${el.clientWidth},H:${el.scrollHeight}>${el.clientHeight})`
            );
          }
        }
        return { cjk: [...new Set(cjkMatches)].slice(0, 12), overflows };
      }, scopeSelector);
      expect(check.cjk, `Unexpected CJK in ${scopeSelector}: ${check.cjk.join(', ')}`).toEqual([]);
      expect(check.overflows, `Button overflow in ${scopeSelector}`).toEqual([]);
    };

    // 1. Open in English mode (?lang=en) on Title main menu + unlock all for full Archive/World check
    await page.goto('/?lang=en&unlock_all=1&skip_welcome=1&instant_story=1');
    await expect(page.getByTestId('title-screen')).toBeVisible();
    await expect(page.getByTestId('title-prologue-btn')).toBeVisible();
    await page.waitForTimeout(300);

    // 2. Prologue Book in English (await artwork decode & settle entry animation)
    await page.getByTestId('title-prologue-btn').click();
    await expect(page.getByTestId('prologue-modal')).toBeVisible();
    await expect(page.getByTestId('prologue-modal')).toContainText('Static Calamity');
    await expect
      .poll(
        async () =>
          page.locator('.prologue-plate-img').evaluateAll((imgs) =>
            imgs.length >= 1 &&
            imgs.every((el) => {
              const img = el as HTMLImageElement;
              return img.complete && img.naturalWidth > 0;
            })
          ),
        { timeout: 10_000 }
      )
      .toBe(true);
    await page.evaluate(() => {
      for (const el of document.querySelectorAll('.prologue-body, .prologue-world-page, .prologue-plate-img')) {
        for (const anim of el.getAnimations()) {
          try {
            anim.finish();
          } catch {
            // ignore
          }
        }
      }
    });
    await page.waitForTimeout(150);
    await assertZeroCjkAndNoOverflow('[data-testid="prologue-modal"]');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'r2-en-prologue-1280x720.png') });
    await page.getByTestId('prologue-skip-btn').click();
    await expect(page.getByTestId('prologue-modal')).toBeHidden();

    // 3. War Archive in English (Commanders + World + Bonds + Interludes)
    await page.getByTestId('title-archive-btn').click();
    await expect(page.getByTestId('archive-modal')).toBeVisible();
    await expect(page.getByTestId('archive-modal')).toContainText('War Archive');
    await assertZeroCjkAndNoOverflow('[data-testid="archive-modal"]');
    await page.getByTestId('archive-tab-world').click();
    await assertZeroCjkAndNoOverflow('[data-testid="archive-modal"]');
    await page.getByTestId('archive-tab-bonds').click();
    await assertZeroCjkAndNoOverflow('[data-testid="archive-modal"]');
    await page.getByTestId('archive-tab-interludes').click();
    await assertZeroCjkAndNoOverflow('[data-testid="archive-modal"]');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'r2-en-archive-1280x720.png') });

    // 4. Launch Interlude I0 in English from Archive
    await page.getByTestId('archive-replay-interlude_0').click();
    await expect(page.getByTestId('interlude-modal')).toBeVisible();
    await expect(page.getByTestId('interlude-modal')).toContainText('Interlude');
    const curInterludeText = await page.getByTestId('interlude-text').textContent();
    if (!curInterludeText?.includes('canvas flap.')) {
      await page.locator('.interlude-narration-card').click();
    }
    await expect(page.getByTestId('interlude-text')).toContainText('canvas flap.');
    await assertZeroCjkAndNoOverflow('[data-testid="interlude-modal"]');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'r2-en-interlude-1280x720.png') });
    await page.getByTestId('interlude-skip-btn').click();
    await expect(page.getByTestId('interlude-modal')).toBeHidden();
    if (await page.getByTestId('archive-modal').isVisible().catch(() => false)) {
      await page.getByTestId('archive-close-btn').click();
      await expect(page.getByTestId('archive-modal')).toBeHidden();
    }

    // 5. Campaign World Map + Deploy 0-1 Briefing Dossier & Dialogue in English
    await page.getByTestId('title-campaign-btn').click();
    await expect(page.getByTestId('world-map-view')).toBeVisible();
    await assertZeroCjkAndNoOverflow('[data-testid="world-map-view"]');
    await page.getByTestId('world-deploy-btn').click();
    // Skip I0 if auto-played
    if (await page.getByTestId('interlude-modal').isVisible({ timeout: 2500 }).catch(() => false)) {
      await page.getByTestId('interlude-skip-btn').click();
    }
    await expect(page.getByTestId('briefing-dossier-panel')).toBeVisible({ timeout: 20_000 });
    await assertZeroCjkAndNoOverflow('[data-testid="briefing-dossier-panel"]');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'r2-en-briefing-1280x720.png') });
    await page.getByTestId('briefing-enter-dialogue-btn').click();
    await expect(page.getByTestId('story-dialogue-text')).toBeVisible();
    await assertZeroCjkAndNoOverflow('[data-testid="story-theater-modal"]');
    await page.getByTestId('story-skip-btn').click();
    await expect(page.getByTestId('story-theater-modal')).toBeHidden();

    // 6. Active English Battle HUD + Projected Badges + Mission Checklist + Rail Boss HUD (zero CJK)
    await expect(page.getByTestId('info-card')).toBeVisible({ timeout: 15_000 });
    await waitForMoreFrames(page, 4, 60_000);
    await assertZeroCjkAndNoOverflow('.hud-root');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'r2-en-battle-batch2-1280x720.png') });

    // Verify 2-4 Rail Boss English HUD + Replay Theater tab zero CJK
    await page.goto('/?lang=en&map=campaign_2_4&autostart=1&unlock_all=1&instant_story=1');
    if (await page.getByTestId('interlude-modal').isVisible({ timeout: 2500 }).catch(() => false)) {
      await page.getByTestId('interlude-skip-btn').click();
    }
    if (await page.getByTestId('story-theater-modal').isVisible({ timeout: 2500 }).catch(() => false)) {
      await page.getByTestId('story-skip-btn').click();
    }
    await expect(page.getByTestId('boss-status-bar')).toBeVisible({ timeout: 15_000 });
    await waitForMoreFrames(page, 4, 60_000);
    await assertZeroCjkAndNoOverflow('.hud-root');

    expect(errors).toEqual([]);
  });

  test('r3-steamdeck-1280x800-slots-achievements-and-web-demo-slice', async ({ page }) => {
    test.setTimeout(180_000);
    const errors = trackPageErrors(page);
    await page.setViewportSize({ width: 1280, height: 800 });

    // 1. Steam Deck 1280x800 Title + 3 Save Slots + 30 Stamp Achievements (EN)
    await page.goto('/?lang=en&skip_welcome=1&instant_story=1');
    await expect(page.getByTestId('title-screen')).toBeVisible();
    await expect(page.getByTestId('title-slots-btn')).toBeVisible();
    await expect(page.getByTestId('title-achievements-btn')).toBeVisible();
    await waitForFrames(page, 2, 60_000);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'r3-deck-title-1280x800.png') });

    // Open Save Slots modal -> verify 3 slots + switch slot_2 + verify 30 achievements
    await page.getByTestId('title-slots-btn').click();
    await expect(page.getByTestId('profile-slots-modal')).toBeVisible();
    await expect(page.getByTestId('save-slot-card-slot_1')).toBeVisible();
    await expect(page.getByTestId('save-slot-card-slot_2')).toBeVisible();
    await expect(page.getByTestId('save-slot-card-slot_3')).toBeVisible();
    await page.getByTestId('switch-slot-slot_2').click();
    await expect(page.getByTestId('profile-status-banner')).toContainText('Slot 2');

    await page.getByTestId('profile-tab-achievements').click();
    await expect(page.getByTestId('achievements-panel')).toBeVisible();
    await expect(page.locator('[data-testid^="achievement-item-"]')).toHaveCount(30);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'r3-deck-profile-1280x800.png') });
    await page.getByTestId('profile-modal-close-btn').click();
    await expect(page.getByTestId('profile-slots-modal')).toBeHidden();

    // 2. Web Free Demo Slice (?demo=1) boundaries & badges
    await page.goto('/?demo=1&lang=en&skip_welcome=1&skip_interlude=1&unlock_all=1&instant_story=1');
    await expect(page.getByTestId('web-demo-badge')).toBeVisible();
    await page.getByTestId('title-campaign-btn').click();
    await expect(page.getByTestId('world-map-view')).toBeVisible();
    await expect(page.getByTestId('world-node-prologue_0_1')).toBeEnabled();
    await expect(page.getByTestId('world-node-prologue_0_3')).toBeEnabled();
    await expect(page.getByTestId('world-node-campaign_1_1')).toBeDisabled();

    // Skirmish & Puzzles demo gating
    await page.getByTestId('launcher-tab-skirmish').click();
    await expect(page.getByTestId('start-rivet_outpost')).toBeEnabled();
    await expect(page.getByTestId('start-twin_crossings')).toBeEnabled();
    await expect(page.getByTestId('start-thunder_mesa')).toBeDisabled();

    await page.getByTestId('launcher-tab-puzzles').click();
    await expect(page.getByTestId('start-puzzle_01')).toBeEnabled();
    await expect(page.getByTestId('start-puzzle_03')).toBeEnabled();
    await expect(page.getByTestId('start-puzzle_04')).toBeDisabled();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'r3-web-demo-slice-1280x800.png') });

    expect(errors).toEqual([]);
  });

  test('cinematic-turn-banner-extra-quality-and-endgame-co-speech', async ({ page }) => {
    test.setTimeout(240_000);
    const errors = trackPageErrors(page);
    await page.setViewportSize({ width: 1280, height: 720 });

    // 1. 进入 0-1 战局（跳欢迎与幕间），验证全屏开局/回合标识动效 + Extra 画质按钮
    await page.goto('/?skip_welcome=1&skip_interlude=1&instant_story=1&hold_turn_banner=1');
    await expect(page.getByTestId('title-campaign-btn')).toBeVisible({ timeout: 30_000 });
    await page.getByTestId('title-campaign-btn').click();
    await expect(page.getByTestId('world-map-view')).toBeVisible();
    await page.getByTestId('world-deploy-btn').click();
    await expect(page.getByTestId('story-theater-modal')).toBeVisible();
    await page.getByTestId('story-skip-btn').click();
    await expect(page.getByTestId('story-theater-modal')).toBeHidden();

    // 捕获全屏开局/回合标识动效（镜头拉远 + 全屏横幅）
    const turnToast = page.getByTestId('turn-toast');
    await expect(turnToast).toBeVisible({ timeout: 10_000 });
    await page.waitForTimeout(450);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'cinematic-turn-banner-1280x720.png') });
    await turnToast.click();
    await expect(turnToast).toBeHidden({ timeout: 10_000 });

    // 验证设置抽屉中画质档已升级为 Extra / 标准 / 省电
    await page.getByTestId('settings-btn').click();
    await expect(page.getByTestId('quality-extra-btn')).toBeVisible();
    await page.getByTestId('settings-btn').click();

    // 2. 验证终局结算 -> 我方参战 CO 超大剪纸立绘随机感言
    await page.goto('/?map=prologue_0_2&autostart=1&e2e_m3a=win');
    await waitForFrames(page, 2, 60_000);
    await page.getByTestId('end-turn-btn').dispatchEvent('click');
    await expect(page.getByTestId('end-turn-btn')).toHaveText('确认结束?');
    await page.getByTestId('end-turn-btn').dispatchEvent('click');
    await expect(page.getByTestId('victory-modal')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId('victory-continue-btn')).toBeVisible();
    await page.getByTestId('victory-continue-btn').click();
    await expect(page.getByTestId('endgame-co-speech')).toBeVisible();
    await expect(page.getByTestId('endgame-co-speech-text')).not.toBeEmpty();
    const speechImg = page.locator('[data-testid="endgame-co-speech"] img.story-portrait-img');
    await expect(speechImg).toBeVisible();
    const box = await speechImg.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.width).toBeGreaterThan(150);
    expect(box!.height).toBeGreaterThan(220);
    await page.waitForTimeout(450);
    expect(await collectButtonOverflows(page)).toEqual([]);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'endgame-co-speech-1280x720.png') });

    // 3. 验证实时拍立得纪念卡展示（不下载）并收入典藏馆纪念册
    await page.getByTestId('speech-polaroid-btn').click();
    await expect(page.getByTestId('polaroid-lightbox-modal')).toBeVisible();
    await expect(page.getByTestId('polaroid-photo-img')).toBeVisible();
    await expect(page.getByTestId('polaroid-saved-badge')).toBeVisible();
    await page.waitForTimeout(450);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'polaroid-lightbox-1280x720.png') });
    await page.getByTestId('polaroid-open-album-btn').click();
    await expect(page.getByTestId('archive-polaroids-panel')).toBeVisible();
    await expect(page.getByTestId('archive-polaroid-card-prologue_0_2')).toBeEnabled();
    await expect(page.getByTestId('archive-polaroid-card-campaign_2_4')).toBeDisabled();
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'archive-polaroids-1280x720.png') });
    await page.getByTestId('archive-close-btn').click();

    await page.getByTestId('speech-launcher-btn').click();
    await expect(page.getByTestId('launcher-modal')).toBeVisible();

    expect(errors).toEqual([]);
  });

  test('battle-walkin-dive-camera-and-compact-strip', async ({ page }) => {
    test.setTimeout(240_000);
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
    });
    page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));

    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/?autostart=1&map=prologue_0_1&skip_welcome=1&skip_interlude=1&instant_story=1&hold_battle_theater=1');
    await waitForFrames(page, 2, 60_000);

    // 跳过开场剧情与引导便签
    for (let i = 0; i < 12; i++) {
      const skipStory = page.getByTestId('story-skip-btn');
      if (await skipStory.isVisible().catch(() => false)) {
        await skipStory.click();
        await page.waitForTimeout(160);
      } else {
        break;
      }
    }
    const turnBanner = page.getByTestId('turn-transition-banner');
    if (await turnBanner.isVisible().catch(() => false)) {
      await turnBanner.click();
      await page.waitForTimeout(180);
    }
    if (await page.getByTestId('tutorial-sticky').isVisible().catch(() => false)) {
      await page.getByTestId('dismiss-hint-btn').dispatchEvent('click');
    }
    const gotItBtn = page.getByRole('button', { name: '知道了' });
    if (await gotItBtn.isVisible().catch(() => false)) {
      await gotItBtn.click();
    }

    // 1. 校验单位待命徽章已全面切换为原创炽焰纹章（彻底消除白底红圆点），并拍棋盘截图确认
    await expect(page.locator('.ready-pip-dot')).toHaveCount(0);
    await expect(page.locator('[data-faction-emblem="crimson"]').first()).toBeVisible();
    await waitForMoreFrames(page, 2, 30_000);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'faction-emblem-board-1280x720.png') });

    // 2. 校验设置抽屉中的「战斗画面」默认「仅玩家」且三档完整
    await page.getByTestId('settings-btn').dispatchEvent('click');
    await expect(page.getByTestId('battle-anim-player_only-btn')).toHaveClass(/is-active/);
    await expect(page.getByTestId('battle-anim-all-btn')).toBeVisible();
    await expect(page.getByTestId('battle-anim-off-btn')).toBeVisible();
    await expect(page.getByTestId('battle-cam-player_dive-btn')).toHaveClass(/is-active/);
    await page.getByTestId('settings-btn').dispatchEvent('click');

    // 3. 触发玩家攻击（0-1 轻坦 (2,4) 移动至 (5,4) 攻击 (6,4) 侦察车）展开大画面华丽立体书剧场
    await waitForMoreFrames(page, 2, 30_000);
    const ltPt = await projectTile(page, 2, 4, 6);
    await page.mouse.click(ltPt.x, ltPt.y);
    await expect(page.getByTestId('info-card')).toContainText('轻型巡洋坦', { timeout: 10_000 });
    await waitForMoreFrames(page, 2, 30_000);
    const bridgePt = await projectTile(page, 5, 4, 12);
    await page.mouse.click(bridgePt.x, bridgePt.y);
    await expect(page.getByTestId('action-menu')).toBeVisible({ timeout: 10_000 });
    await page.locator('[data-testid="action-menu"] button.is-danger').click();
    await waitForMoreFrames(page, 2, 30_000);
    const sctPt = await projectTile(page, 6, 4, 6);
    await page.mouse.click(sctPt.x, sctPt.y);

    // 校验大画面立体书剧场、2.5D 透视地台、CO 台词气泡、分幕进度条与伤害印章
    const theater = page.getByTestId('battle-theater-overlay');
    await expect(theater).toBeVisible({ timeout: 18_000 });
    await expect(page.getByTestId('battle-theater-canvas')).toBeVisible();
    await expect(page.getByTestId('battle-theater-attacker-squad')).toBeVisible();
    await expect(page.getByTestId('battle-theater-defender-squad')).toBeVisible();
    await expect(page.getByTestId('battle-theater-beat-indicator')).toBeVisible();
    await expect(page.getByTestId('settings-btn')).toHaveCount(0);

    // 等待推进到命中受击与 CO 发言阶段（左侧或右侧台词气泡均视为分幕台词生效）
    await expect(page.getByTestId('combat-damage-badge')).toBeVisible({ timeout: 20_000 });
    const anyCoSpeech = page.locator(
      '[data-testid="battle-theater-co-speech-right"], [data-testid="battle-theater-co-speech-left"]'
    );
    await expect(anyCoSpeech.first()).toBeVisible({ timeout: 10_000 });

    const stageBox = await page.getByTestId('battle-theater-stage').boundingBox();
    expect(stageBox).not.toBeNull();
    expect(stageBox!.width).toBeGreaterThan(800);
    expect(stageBox!.height).toBeGreaterThan(420);

    await page.waitForTimeout(550);
    await waitForMoreFrames(page, 2, 30_000);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'battle-theater-1280x720.png') });

    // 按空格提前跳过大剧场并恢复 MatchHud
    await page.keyboard.press('Space');
    await expect(theater).toHaveCount(0, { timeout: 5_000 });
    await expect(page.getByTestId('settings-btn')).toBeVisible({ timeout: 5_000 });

    expect(errors).toEqual([]);
  });
});
