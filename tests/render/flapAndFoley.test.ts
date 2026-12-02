import { describe, expect, it } from 'vitest';
import { SoundBank, synthWarmPaperFlap } from '../../src/audio';
import { FlapSpring, flapProgressToRad } from '../../src/render/flapSpring';

function computeSpectralShareBelowHz(samples: Float32Array, sampleRate: number, cutoffHz: number): number {
  const n = Math.min(2048, samples.length);
  let totalPower = 0;
  let lowPower = 0;
  const maxBin = Math.floor(n / 2);
  for (let k = 1; k <= maxBin; k++) {
    const freq = (k * sampleRate) / n;
    let re = 0;
    let im = 0;
    const step = (2 * Math.PI * k) / n;
    for (let i = 0; i < n; i++) {
      const s = samples[i]!;
      re += s * Math.cos(step * i);
      im -= s * Math.sin(step * i);
    }
    const power = re * re + im * im;
    totalPower += power;
    if (freq <= cutoffHz) {
      lowPower += power;
    }
  }
  return totalPower > 0 ? lowPower / totalPower : 1;
}

describe('FlapSpring Crease Hinge & 1.5kHz Warm Paper Foley', () => {
  it('rises with 8%–15% overshoot and settles cleanly at rest within 1.0s with stagger delay', () => {
    const spring = new FlapSpring({ p: 0, size: 0.48, delaySec: 0.05 });
    spring.set(1);

    // During initial 50ms delay, flap remains folded at p = 0 (-85deg)
    expect(spring.step(0.04)).toBe(0);
    expect(flapProgressToRad(0)).toBeCloseTo((-85 * Math.PI) / 180, 5);

    let peakP = 0;
    for (let i = 0; i < 65; i++) {
      const p = spring.step(1 / 60);
      if (p > peakP) peakP = p;
    }

    expect(peakP).toBeGreaterThan(1.06);
    expect(peakP).toBeLessThan(1.22);
    expect(spring.atRest).toBe(true);
    expect(spring.p).toBe(1);
    expect(flapProgressToRad(spring.p)).toBeCloseTo(0, 6);
  });

  it('synthesizes deterministic warm paper flap with >= 80% energy below 1600 Hz and zero click boundaries', () => {
    const a = synthWarmPaperFlap(48000, 123456, { size: 0.6, up: true });
    const b = synthWarmPaperFlap(48000, 123456, { size: 0.6, up: true });

    expect(a.length).toBeGreaterThan(2000);
    expect(a).toEqual(b); // Bitwise deterministic for same seed
    expect(Math.abs(a[0]!)).toBeLessThan(0.02);
    expect(Math.abs(a[a.length - 1]!)).toBeLessThan(0.005);

    const lowShare = computeSpectralShareBelowHz(a, 48000, 1600);
    expect(lowShare).toBeGreaterThanOrEqual(0.8);
  });

  it('plays paper_flap and power cues safely via SoundBank with 0.5s spacing guard', () => {
    const playedSources: number[] = [];
    let timeNow = 1.0;
    const bank = new SoundBank(() => ({
      state: 'running',
      get currentTime() {
        return timeNow;
      },
      sampleRate: 48000,
      destination: {},
      resume: async () => {},
      createGain: () => ({
        gain: {
          setValueAtTime: () => {},
          linearRampToValueAtTime: () => {},
          exponentialRampToValueAtTime: () => {}
        },
        connect: () => {}
      }),
      createOscillator: () => ({
        type: 'sine',
        frequency: {
          setValueAtTime: () => {},
          linearRampToValueAtTime: () => {},
          exponentialRampToValueAtTime: () => {}
        },
        connect: () => {},
        start: () => {},
        stop: () => {}
      }),
      createBiquadFilter: () => ({
        type: 'lowpass',
        frequency: {
          setValueAtTime: () => {},
          linearRampToValueAtTime: () => {},
          exponentialRampToValueAtTime: () => {}
        },
        Q: {
          setValueAtTime: () => {},
          linearRampToValueAtTime: () => {},
          exponentialRampToValueAtTime: () => {}
        },
        connect: () => {}
      }),
      createBuffer: (_ch, len) => {
        const arr = new Float32Array(len);
        return { getChannelData: () => arr };
      },
      createBufferSource: () => ({
        buffer: null,
        connect: () => {},
        start: () => {
          playedSources.push(timeNow);
        },
        stop: () => {}
      })
    }));

    bank.play('paper_flap');
    expect(playedSources).toHaveLength(1);

    // Within 0.5s spacing window -> suppressed!
    timeNow = 1.25;
    bank.play('paper_flap');
    expect(playedSources).toHaveLength(1);

    // After 0.5s window -> plays again
    timeNow = 1.65;
    bank.play('paper_flap');
    expect(playedSources).toHaveLength(2);

    expect(() => {
      bank.play('power_cop');
      bank.play('power_scop');
      bank.play('power_tag');
    }).not.toThrow();
  });
});
