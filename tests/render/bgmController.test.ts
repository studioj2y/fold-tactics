import { describe, expect, it } from 'vitest';
import {
  BGM_TRACK_PROFILES,
  BGM_TRACK_URLS,
  BgmController,
  DEFAULT_BGM_FADE_MS,
  DEFAULT_BGM_VOLUME,
  resolveActiveBgmTrack,
  type AudioElementLike
} from '../../src/audio/BgmController';

interface MockAudioHandle {
  readonly src: string;
  readonly el: AudioElementLike;
  playCount: number;
  pauseCount: number;
}

function createMockFactory(opts: {
  readonly rejectPlay?: boolean;
  readonly throwOnPlay?: boolean;
} = {}) {
  const created = new Map<string, MockAudioHandle>();
  const factory = (src: string): AudioElementLike => {
    let paused = true;
    const handle: MockAudioHandle = {
      src,
      playCount: 0,
      pauseCount: 0,
      el: {
        src,
        loop: false,
        volume: 1,
        muted: false,
        currentTime: 0,
        preload: 'none',
        get paused() {
          return paused;
        },
        play() {
          handle.playCount += 1;
          if (opts.throwOnPlay) {
            throw new Error('Autoplay blocked synchronously');
          }
          if (opts.rejectPlay) {
            return Promise.reject(new Error('NotAllowedError'));
          }
          paused = false;
          return Promise.resolve();
        },
        pause() {
          handle.pauseCount += 1;
          paused = true;
        }
      }
    };
    created.set(src, handle);
    return handle.el;
  };
  return { created, factory };
}

describe('BgmController & Scene Track Mapping', () => {
  it('maps welcome/menu/launcher/showcases, regular battles, and Rail Boss 2-4 cleanly', () => {
    expect(
      resolveActiveBgmTrack({
        viewMode: 'match',
        titleOpen: true,
        launcherOpen: false,
        mapId: 'campaign_2_4',
        hasBoss: true
      })
    ).toBe('bgm_menu');
    expect(
      resolveActiveBgmTrack({
        viewMode: 'match',
        titleOpen: false,
        launcherOpen: true,
        mapId: 'campaign_2_4',
        hasBoss: true
      })
    ).toBe('bgm_menu');
    expect(
      resolveActiveBgmTrack({
        viewMode: 'diorama',
        titleOpen: false,
        launcherOpen: false,
        mapId: 'campaign_2_4',
        hasBoss: true
      })
    ).toBe('bgm_menu');
    expect(
      resolveActiveBgmTrack({
        viewMode: 'catalog',
        titleOpen: false,
        launcherOpen: false,
        mapId: 'rivet_outpost',
        hasBoss: false
      })
    ).toBe('bgm_menu');

    expect(
      resolveActiveBgmTrack({
        viewMode: 'match',
        titleOpen: false,
        launcherOpen: false,
        mapId: 'rivet_outpost',
        hasBoss: false
      })
    ).toBe('bgm_frontline');
    expect(
      resolveActiveBgmTrack({
        viewMode: 'match',
        titleOpen: false,
        launcherOpen: false,
        mapId: 'campaign_2_3',
        hasBoss: false
      })
    ).toBe('bgm_frontline');

    expect(
      resolveActiveBgmTrack({
        viewMode: 'match',
        titleOpen: false,
        launcherOpen: false,
        mapId: 'campaign_2_4',
        hasBoss: false
      })
    ).toBe('bgm_boss');
    expect(
      resolveActiveBgmTrack({
        viewMode: 'match',
        titleOpen: false,
        launcherOpen: false,
        mapId: 'custom_rail_test',
        hasBoss: true
      })
    ).toBe('bgm_boss');
  });

  it('defers playback until unlock(), loops at ~0.28 volume, and crossfades across 500ms', () => {
    const { created, factory } = createMockFactory();
    const bgm = new BgmController({ autoTick: false, createAudio: factory });

    expect(DEFAULT_BGM_VOLUME).toBeCloseTo(0.28, 3);
    expect(DEFAULT_BGM_FADE_MS).toBe(500);

    bgm.setTrack('bgm_menu');
    const menu = created.get(BGM_TRACK_URLS.bgm_menu)!;
    expect(menu.el.loop).toBe(true);
    expect(menu.playCount).toBe(0);
    expect(bgm.isUnlocked()).toBe(false);

    bgm.unlock();
    expect(bgm.isUnlocked()).toBe(true);
    expect(menu.playCount).toBe(1);
    expect(menu.el.paused).toBe(false);
    expect(menu.el.volume).toBe(0);

    bgm.step(250);
    expect(menu.el.volume).toBeCloseTo(0.14, 3);
    bgm.step(250);
    expect(menu.el.volume).toBeCloseTo(0.28, 3);

    // 切换至常规战斗曲目 bgm_frontline，500ms 交叉淡入淡出
    menu.el.currentTime = 14.5;
    bgm.setTrack('bgm_frontline');
    const frontline = created.get(BGM_TRACK_URLS.bgm_frontline)!;
    expect(frontline.playCount).toBe(1);
    expect(frontline.el.volume).toBe(0);

    bgm.step(250);
    expect(menu.el.volume).toBeCloseTo(0.14, 3);
    expect(frontline.el.volume).toBeCloseTo(0.14, 3);

    bgm.step(250);
    expect(menu.el.volume).toBe(0);
    expect(menu.el.paused).toBe(true);
    expect(menu.el.currentTime).toBe(0);
    expect(frontline.el.volume).toBeCloseTo(0.28, 3);

    // 中途逆转切回 bgm_boss 后再半途切至 bgm_menu，验证无突跳
    bgm.setTrack('bgm_boss');
    const boss = created.get(BGM_TRACK_URLS.bgm_boss)!;
    bgm.step(250);
    expect(frontline.el.volume).toBeCloseTo(0.14, 3);
    expect(boss.el.volume).toBeCloseTo(0.14, 3);

    bgm.setTrack('bgm_menu');
    bgm.step(250);
    expect(menu.el.volume).toBeCloseTo(0.14, 3);
    expect(boss.el.volume).toBeCloseTo(0.07, 3);
    bgm.step(250);
    expect(menu.el.volume).toBeCloseTo(0.28, 3);
    expect(boss.el.paused).toBe(true);
    expect(frontline.el.paused).toBe(true);

    bgm.dispose();
  });

  it('reuses mute state seamlessly without losing track position', () => {
    const { created, factory } = createMockFactory();
    const bgm = new BgmController({ autoTick: false, createAudio: factory });

    bgm.setTrack('bgm_frontline');
    bgm.unlock();
    bgm.step(500);
    const frontline = created.get(BGM_TRACK_URLS.bgm_frontline)!;
    frontline.el.currentTime = 42;
    expect(frontline.el.volume).toBeCloseTo(0.28, 3);

    bgm.setMuted(true);
    expect(bgm.isMuted()).toBe(true);
    expect(frontline.el.muted).toBe(true);
    expect(frontline.el.volume).toBe(0);
    expect(frontline.el.paused).toBe(true);
    expect(frontline.el.currentTime).toBe(42);

    // 静音状态下切换曲目不调用 play()
    bgm.setTrack('bgm_boss');
    const boss = created.get(BGM_TRACK_URLS.bgm_boss)!;
    expect(boss.playCount).toBe(0);
    expect(boss.el.muted).toBe(true);

    // 解除静音后淡入当前目标曲目
    bgm.setMuted(false);
    expect(bgm.isMuted()).toBe(false);
    expect(boss.playCount).toBe(1);
    expect(boss.el.muted).toBe(false);
    bgm.step(500);
    expect(boss.el.volume).toBeCloseTo(0.28, 3);

    bgm.dispose();
  });

  it('swallows headless autoplay rejections, synchronous throws, and Node no-Audio environments cleanly', async () => {
    const rejecting = createMockFactory({ rejectPlay: true });
    const bgmReject = new BgmController({ autoTick: false, createAudio: rejecting.factory });
    bgmReject.setTrack('bgm_menu');
    expect(() => bgmReject.unlock()).not.toThrow();
    await Promise.resolve();
    expect(bgmReject.isUnlocked()).toBe(false);
    bgmReject.dispose();

    const throwing = createMockFactory({ throwOnPlay: true });
    const bgmThrow = new BgmController({ autoTick: false, createAudio: throwing.factory });
    bgmThrow.setTrack('bgm_menu');
    expect(() => bgmThrow.unlock()).not.toThrow();
    expect(bgmThrow.isUnlocked()).toBe(false);
    bgmThrow.dispose();

    const nodeNoAudio = new BgmController();
    nodeNoAudio.setTrack('bgm_boss');
    expect(() => {
      nodeNoAudio.unlock();
      nodeNoAudio.step(500);
      nodeNoAudio.setMuted(true);
      nodeNoAudio.setMuted(false);
      nodeNoAudio.dispose();
    }).not.toThrow();
  });

  it('routes R2 11-track dynamic theater/interlude/crisis/victory themes and respects volumeScale on unlock', () => {
    expect(Object.keys(BGM_TRACK_PROFILES)).toHaveLength(11);
    expect(
      resolveActiveBgmTrack({
        viewMode: 'match',
        titleOpen: false,
        launcherOpen: false,
        interludeOpen: true,
        mapId: 'campaign_1_1',
        hasBoss: false
      })
    ).toBe('bgm_interlude');
    expect(
      resolveActiveBgmTrack({
        viewMode: 'match',
        titleOpen: false,
        launcherOpen: false,
        mapId: 'campaign_1_1',
        hasBoss: false,
        theaterFaction: 'verdant'
      })
    ).toBe('bgm_verdant');
    expect(
      resolveActiveBgmTrack({
        viewMode: 'match',
        titleOpen: false,
        launcherOpen: false,
        mapId: 'campaign_1_4',
        hasBoss: false,
        theaterFaction: 'amber',
        isCrisis: true
      })
    ).toBe('bgm_crisis');
    expect(
      resolveActiveBgmTrack({
        viewMode: 'match',
        titleOpen: false,
        launcherOpen: false,
        mapId: 'campaign_2_4',
        hasBoss: true,
        isVictory: true
      })
    ).toBe('bgm_victory');

    const { created, factory } = createMockFactory();
    const bgm = new BgmController({ autoTick: false, createAudio: factory });
    bgm.setVolumeScale(0.5);
    bgm.setTrack('bgm_frontline');
    bgm.unlock();
    bgm.step(500);
    const frontline = created.get(BGM_TRACK_URLS.bgm_frontline)!;
    expect(frontline.el.volume).toBeCloseTo(0.14, 3);
    bgm.dispose();
  });
});
