import { describe, expect, it } from 'vitest';
import {
  isReducedMotionPreferred,
  runBattleTheaterBeatCue,
  runBattleTheaterIntroTimeline,
  runEndgameBannerTimeline,
  runEndgameSpeechTimeline,
  runPowerCutInTimeline,
  runTurnBannerTimeline
} from '../../src/ui/animeMotion';

describe('animeMotion reduced-motion & lifecycle safety', () => {
  it('defaults to reduced-motion safe noop outside browser DOM and returns cancellable handles', () => {
    expect(isReducedMotionPreferred()).toBe(true);

    const handles = [
      runBattleTheaterIntroTimeline(null),
      runBattleTheaterBeatCue(null, 'atk_callout'),
      runBattleTheaterBeatCue(null, 'def_hit'),
      runPowerCutInTimeline(null),
      runTurnBannerTimeline(null),
      runEndgameBannerTimeline(null),
      runEndgameSpeechTimeline(null)
    ];

    for (const h of handles) {
      expect(typeof h.cancel).toBe('function');
      expect(() => h.cancel()).not.toThrow();
    }
  });
});
