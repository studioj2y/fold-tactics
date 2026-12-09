import { describe, expect, it } from 'vitest';
import {
  INTERLUDES,
  getInterludeAfterMap,
  getInterludeBeforeMap,
  getInterludeById,
  type InterludeBeat
} from '../../src/data/interludes';
import { CAMPAIGN_MAPS, getBuiltinMap } from '../../src/data/maps';
import {
  INTERLUDE_CHOICES_STORAGE_KEY,
  INTERLUDE_SEEN_STORAGE_KEY,
  hasSkipInterludeParam,
  loadInterludeChoices,
  loadSeenInterludes,
  markInterludeSeen,
  recordInterludeChoice,
  shouldAutoPlayInterlude,
  type StorageLike
} from '../../src/ui/interludeProgress';
import {
  collectInterludeBacklog,
  createInitialInterludeCursor,
  resolveCurrentInterludeContent,
  stepInterludeCursor
} from '../../src/ui/InterludeModal';
import { resolveCoPortraitUrl } from '../../src/ui/portraitResolver';

const FORBIDDEN_ARIEL_PRE_2_3_TOKENS = [
  '白羽传令号',
  '白羽',
  '封存',
  '机密',
  '非作战',
  '战车',
  '座驾',
  '联合演算所',
  '加急公文',
  '最高动员令',
  '参谋批示',
  '前代王牌',
  '传奇战术官'
];

function countHan(text: string): number {
  return (text.match(/[\u4e00-\u9fa5]/g) ?? []).length;
}

function createMemoryStorage(throwOnWrite = false): StorageLike {
  const store = new Map<string, string>();
  return {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, val) => {
      if (throwOnWrite) {
        throw new Error('QuotaExceededError');
      }
      store.set(key, val);
    }
  };
}

describe('Interlude Phase 1: data, progress & modal cursor logic', () => {
  it('covers all 11 campaign maps with beforeMapId plus campaign_2_4 epilogue (12 total) within 8..14 beats', () => {
    expect(INTERLUDES).toHaveLength(12);

    for (const mapSpec of CAMPAIGN_MAPS) {
      const pre = getInterludeBeforeMap(mapSpec.id);
      expect(pre, `Missing interlude before ${mapSpec.id}`).not.toBeNull();
      expect(pre?.beforeMapId).toBe(mapSpec.id);
    }
    expect(getInterludeBeforeMap('')).toBeNull();

    const epilogue = getInterludeAfterMap('campaign_2_4');
    expect(epilogue?.id).toBe('interlude_epilogue');

    for (const spec of INTERLUDES) {
      expect(getInterludeById(spec.id)?.id).toBe(spec.id);
      expect(spec.beats.length).toBeGreaterThanOrEqual(8);
      expect(spec.beats.length).toBeLessThanOrEqual(14);
    }
  });

  it('enforces writing voice rules, portrait validity, #000000 ban, and Ariel pre-2-3 anti-spoiler', () => {
    const validExpressions = new Set(['default', 'happy', 'serious', 'shocked']);
    const validMoods = new Set(['calm', 'excited', 'angry', 'smug', 'shocked']);
    const preRevealIds = new Set(INTERLUDES.slice(0, 10).map((s) => s.id)); // interlude_0..interlude_9

    const serialized = JSON.stringify(INTERLUDES);
    expect(serialized).not.toContain('#000000');
    expect(serialized).not.toContain('林海炮学');

    for (const spec of INTERLUDES) {
      const checkLine = (line: {
        speakerCo: string;
        side: string;
        text: string;
        expression?: string;
        mood?: string;
      }) => {
        expect(countHan(line.text)).toBeLessThanOrEqual(60);
        expect(validExpressions.has(line.expression ?? '')).toBe(true);
        expect(validMoods.has(line.mood ?? '')).toBe(true);
        expect(line.side === 'left' || line.side === 'right').toBe(true);
        const url = resolveCoPortraitUrl(line.speakerCo as never, (line.expression ?? 'default') as never);
        expect(url).toMatch(/^\/assets\/portraits\/[a-z_]+\.webp$/);
        if (line.speakerCo === 'zero') {
          expect(line.text).not.toMatch(/[！!]/);
        }
        if (line.speakerCo !== 'cog') {
          expect(line.text).not.toContain('小家伙');
        }
      };

      const textsInSpec: string[] = [];
      for (const beat of spec.beats) {
        if (beat.kind === 'line') {
          checkLine(beat.line);
          textsInSpec.push(beat.line.text);
        } else if (beat.kind === 'narration') {
          expect(beat.text.trim().length).toBeGreaterThan(0);
          textsInSpec.push(beat.text);
        } else if (beat.kind === 'prop') {
          expect(beat.caption.trim().length).toBeGreaterThan(0);
          textsInSpec.push(beat.caption);
        } else {
          expect(beat.options.length).toBeGreaterThanOrEqual(2);
          textsInSpec.push(beat.prompt);
          for (const opt of beat.options) {
            textsInSpec.push(opt.label);
            for (const r of opt.reply) {
              checkLine(r);
              textsInSpec.push(r.text);
            }
          }
        }
      }

      if (preRevealIds.has(spec.id)) {
        const joined = textsInSpec.join('\n');
        for (const token of FORBIDDEN_ARIEL_PRE_2_3_TOKENS) {
          expect(joined, `${spec.id} leaked forbidden token ${token}`).not.toContain(token);
        }
      }
    }

    const epilogueText = JSON.stringify(getInterludeById('interlude_epilogue'));
    expect(epilogueText).toContain('烟囱塔');
    expect(epilogueText).not.toContain('模拟演习场');
    expect(epilogueText).not.toContain('解锁');
    expect(epilogueText).not.toContain('选将');
  });

  it('confirms campaign_1_2 outroScript moved windage foreshadowing to interlude_5 without breaking line floor', () => {
    const map12 = getBuiltinMap('campaign_1_2');
    const outro = map12.campaign?.outroScript ?? [];
    expect(outro.length).toBeGreaterThanOrEqual(4);
    const joinedOutro = outro.map((l) => l.text).join('\n');
    expect(joinedOutro).not.toContain('0.37');
    expect(joinedOutro).not.toContain('零点三七');
    expect(joinedOutro).not.toContain('风偏');

    const i5Text = JSON.stringify(getInterludeById('interlude_5'));
    expect(i5Text).toContain('零点三七');
    expect(i5Text).toContain('海岸气压比');
  });

  it('persists seen interludes & choices safely and honors ?skip_interlude=1', () => {
    const storage = createMemoryStorage();
    expect(hasSkipInterludeParam('?skip_welcome=1')).toBe(false);
    expect(hasSkipInterludeParam('?skip_welcome=1&skip_interlude=1')).toBe(true);

    expect(loadSeenInterludes(storage)).toEqual([]);
    expect(shouldAutoPlayInterlude('interlude_0', [], false)).toBe(true);
    expect(shouldAutoPlayInterlude('interlude_0', [], true)).toBe(false);

    const seen1 = markInterludeSeen('interlude_0', storage);
    expect(seen1).toEqual(['interlude_0']);
    expect(markInterludeSeen('interlude_0', storage)).toEqual(['interlude_0']);
    expect(JSON.parse(storage.getItem(INTERLUDE_SEEN_STORAGE_KEY)!)).toEqual(['interlude_0']);
    expect(shouldAutoPlayInterlude('interlude_0', seen1, false)).toBe(false);

    const choices = recordInterludeChoice('interlude_0', 'tea', storage);
    expect(choices).toEqual({ interlude_0: 'tea' });
    expect(loadInterludeChoices(storage)).toEqual({ interlude_0: 'tea' });
    expect(JSON.parse(storage.getItem(INTERLUDE_CHOICES_STORAGE_KEY)!)).toEqual({
      interlude_0: 'tea'
    });

    // Storage write failures in private/restricted browsers must not throw
    const flakyStorage = createMemoryStorage(true);
    expect(markInterludeSeen('interlude_1', flakyStorage)).toEqual(['interlude_1']);
    expect(recordInterludeChoice('interlude_6', 'dice', flakyStorage)).toEqual({
      interlude_6: 'dice'
    });
  });

  it('steps through regular beats, locks on choices until selected, records reply, and builds backlog cleanly', () => {
    const spec = getInterludeById('interlude_0')!;
    let cursor = createInitialInterludeCursor();
    const choiceBeatIdx = spec.beats.findIndex((b: InterludeBeat) => b.kind === 'choice');
    expect(choiceBeatIdx).toBeGreaterThan(0);

    for (let i = 0; i < choiceBeatIdx; i++) {
      const res = stepInterludeCursor(spec, cursor, 'advance');
      expect(res.nextCursor).not.toBeNull();
      cursor = res.nextCursor!;
    }

    const atChoice = resolveCurrentInterludeContent(spec, cursor);
    expect(atChoice?.kind).toBe('choice');
    expect(atChoice?.isChoiceLocked).toBe(true);

    // Advancing while locked on choice must stay on choice beat
    const lockedRes = stepInterludeCursor(spec, cursor, 'advance');
    expect(lockedRes.nextCursor).toEqual(cursor);

    // Selecting an option unlocks reply sequence
    const pickedRes = stepInterludeCursor(spec, cursor, { selectOptionId: 'tea' });
    expect(pickedRes.chosenOptionId).toBe('tea');
    expect(pickedRes.nextCursor).not.toBeNull();
    cursor = pickedRes.nextCursor!;

    const replyContent = resolveCurrentInterludeContent(spec, cursor);
    expect(replyContent?.kind).toBe('line');
    expect(replyContent?.isChoiceLocked).toBe(false);
    expect(replyContent?.text).toContain('茶杯');

    // Finish remaining beats to null
    let safety = 0;
    while (safety < 30) {
      safety++;
      const stepRes = stepInterludeCursor(spec, cursor, 'advance');
      if (!stepRes.nextCursor) {
        break;
      }
      cursor = stepRes.nextCursor;
    }
    expect(safety).toBeLessThan(30);

    const backlog = collectInterludeBacklog(spec, cursor);
    expect(backlog.length).toBeGreaterThanOrEqual(spec.beats.length);
    expect(backlog.some((b) => b.kind === 'choice' && b.speakerName.includes('端起热红茶'))).toBe(true);
  });
});
