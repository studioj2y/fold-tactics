import { describe, expect, it } from 'vitest';
import {
  SoundBank,
  mapAttackToCue,
  mapMoveTypeToCue,
  synthCardstockPopSnap,
  synthClockworkTreadClick,
  synthPaperConfettiBurst,
  synthWashiTapeTear,
  synthWoodenStampThump,
  type AudioContextLike,
  type SoundCueId
} from '../../src/audio';

function createMockAudioContext() {
  const counts = {
    gains: 0,
    oscs: 0,
    filters: 0,
    buffers: 0,
    sources: 0,
    resumes: 0,
    closes: 0
  };
  let state: AudioContextState = 'suspended';

  const makeParam = () => ({
    setValueAtTime: () => {},
    linearRampToValueAtTime: () => {},
    exponentialRampToValueAtTime: () => {}
  });

  const ctx: AudioContextLike = {
    get state() {
      return state;
    },
    currentTime: 1.5,
    sampleRate: 44100,
    destination: {},
    async resume() {
      counts.resumes += 1;
      state = 'running';
    },
    async close() {
      counts.closes += 1;
      state = 'closed';
    },
    createGain() {
      counts.gains += 1;
      return { gain: makeParam(), connect: () => {} };
    },
    createOscillator() {
      counts.oscs += 1;
      return {
        type: 'sine',
        frequency: makeParam(),
        connect: () => {},
        start: () => {},
        stop: () => {}
      };
    },
    createBiquadFilter() {
      counts.filters += 1;
      return {
        type: 'lowpass',
        frequency: makeParam(),
        Q: makeParam(),
        connect: () => {}
      };
    },
    createBuffer(_channels, length) {
      counts.buffers += 1;
      const data = new Float32Array(length);
      return { getChannelData: () => data };
    },
    createBufferSource() {
      counts.sources += 1;
      return {
        buffer: null,
        connect: () => {},
        start: () => {},
        stop: () => {}
      };
    }
  };

  return { ctx, counts };
}

describe('SoundBank procedural Web Audio engine', () => {
  it('degrades silently when AudioContext is unavailable in headless Node', () => {
    const bank = new SoundBank(() => null);
    expect(bank.isMuted()).toBe(false);
    expect(() => {
      bank.unlock();
      bank.play('ui_tap');
      bank.play('fire_cannon');
      bank.setMuted(true);
      bank.dispose();
    }).not.toThrow();
  });

  it('synthesizes all 15 cues cleanly with cached noise buffer and respects mute state', () => {
    const { ctx, counts } = createMockAudioContext();
    const bank = new SoundBank(() => ctx);

    bank.unlock();
    expect(counts.resumes).toBe(1);

    const allCues: SoundCueId[] = [
      'ui_tap',
      'ui_cancel',
      'ui_stamp',
      'turn_start',
      'move_inf',
      'move_tread',
      'move_hover',
      'move_air',
      'fire_cannon',
      'fire_rocket',
      'fire_mg',
      'explode',
      'capture',
      'build',
      'victory',
      'hit_impact'
    ];

    for (const cue of allCues) {
      bank.play(cue);
    }

    expect(counts.oscs).toBeGreaterThan(10);
    expect(counts.sources).toBeGreaterThan(5);
    // 噪声缓冲区仅分配一次，全曲库缓存复用
    expect(counts.buffers).toBe(1);

    const sourcesBeforeFlap = counts.sources;
    bank.play('fog_peel');
    expect(counts.sources).toBe(sourcesBeforeFlap + 1);
    expect(counts.buffers).toBe(2);

    const oscsBeforeBoss = counts.oscs;
    bank.play('boss_horn');
    bank.play('boss_bombard');
    expect(counts.oscs).toBeGreaterThan(oscsBeforeBoss);

    const oscsBeforeMute = counts.oscs;
    const sourcesBeforeMute = counts.sources;
    bank.setMuted(true);
    expect(bank.isMuted()).toBe(true);
    bank.play('explode');
    bank.play('victory');
    expect(counts.oscs).toBe(oscsBeforeMute);
    expect(counts.sources).toBe(sourcesBeforeMute);

    bank.dispose();
    expect(counts.closes).toBe(1);
  });

  it('maps unit move types and attack weapon tiers accurately', () => {
    expect(mapMoveTypeToCue('INF')).toBe('move_inf');
    expect(mapMoveTypeToCue('EXO')).toBe('move_inf');
    expect(mapMoveTypeToCue('HOVER')).toBe('move_hover');
    expect(mapMoveTypeToCue('AIR')).toBe('move_air');
    expect(mapMoveTypeToCue('TREAD')).toBe('move_tread');

    expect(mapAttackToCue('KAT', 6)).toBe('fire_rocket');
    expect(mapAttackToCue('HOW', 6)).toBe('fire_artillery');
    expect(mapAttackToCue('GUN', 6)).toBe('fire_air');
    expect(mapAttackToCue('HOV', 6)).toBe('fire_hover');
    expect(mapAttackToCue('INF', null)).toBe('fire_mg');
    expect(mapAttackToCue('LT', 0)).toBe('fire_mg');
    expect(mapAttackToCue('LT', 9)).toBe('fire_cannon');
    expect(mapAttackToCue('WLK', 5)).toBe('fire_cannon');
    expect(mapAttackToCue('GUN', 0)).toBe('fire_mg');
  });

  it('synthesizes deterministic R2 papercraft foley presets with ±6% pitch jitter and sample overrides', () => {
    const presets = [
      synthWashiTapeTear(48000, 101),
      synthWoodenStampThump(48000, 202),
      synthCardstockPopSnap(48000, 303),
      synthClockworkTreadClick(48000, 404),
      synthPaperConfettiBurst(48000, 505)
    ];
    for (const buf of presets) {
      expect(buf.length).toBeGreaterThan(2000);
      let peak = 0;
      for (let i = 0; i < buf.length; i++) {
        peak = Math.max(peak, Math.abs(buf[i]!));
      }
      expect(peak).toBeGreaterThan(0.5);
      expect(peak).toBeLessThanOrEqual(0.95);
    }
    expect(synthWashiTapeTear(48000, 101)).toEqual(presets[0]);

    const { ctx, counts } = createMockAudioContext();
    const bank = new SoundBank(() => ctx);
    const jitters = new Set<number>();
    for (let i = 0; i < 12; i++) {
      const j = bank.nextPitchJitter(0.06);
      expect(j).toBeGreaterThanOrEqual(0.94);
      expect(j).toBeLessThanOrEqual(1.06);
      jitters.add(Number(j.toFixed(4)));
    }
    expect(jitters.size).toBeGreaterThan(6);

    bank.play('washi_tear');
    bank.play('capture_tick');
    bank.play('confetti_burst');
    bank.play('damage_creak');
    expect(counts.buffers).toBe(1);

    const customBuf = ctx.createBuffer(1, 2048, 44100);
    bank.registerSampleBuffer('ui_stamp', customBuf);
    const sourcesBeforeOverride = counts.sources;
    bank.play('ui_stamp');
    expect(counts.sources).toBe(sourcesBeforeOverride + 1);
    bank.dispose();
  });
});
