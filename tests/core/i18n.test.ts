import { describe, expect, it } from 'vitest';
import type { CoId, FactionId, MoveType, TerrainId, UnitTypeId, WeatherType } from '../../src/core/types';
import { BUILTIN_MAPS } from '../../src/data/maps';
import { WORLD_ATLAS_REGIONS } from '../../src/data/worldAtlas';
import {
  LOCALE_STORAGE_KEY,
  getLocale,
  localizeCoInfo,
  localizeFactionName,
  localizeMapName,
  localizeMoveType,
  localizeRegionName,
  localizeTerrainName,
  localizeUnitName,
  localizeWeatherName,
  normalizeLocale,
  resolveInitialLocale,
  setLocale,
  subscribeLocale,
  t,
  toggleLocale
} from '../../src/i18n';
import { EN_US_MESSAGES } from '../../src/i18n/en-US';
import { ZH_CN_MESSAGES, type UiMessageKey } from '../../src/i18n/zh-CN';

function makeMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    key(i: number) {
      return [...map.keys()][i] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    }
  };
}

function extractPlaceholders(str: string): string[] {
  return [...str.matchAll(/\{([a-zA-Z0-9_]+)\}/g)].map((m) => m[1]!).sort();
}

describe('M6.4 i18n architecture & zh-CN / en-US dictionaries', () => {
  it('maintains 100% key and placeholder parity between zh-CN and en-US', () => {
    const zhKeys = Object.keys(ZH_CN_MESSAGES) as UiMessageKey[];
    const enKeys = Object.keys(EN_US_MESSAGES) as UiMessageKey[];
    expect(enKeys.sort()).toEqual([...zhKeys].sort());

    for (const key of zhKeys) {
      const zh = ZH_CN_MESSAGES[key];
      const en = EN_US_MESSAGES[key];
      expect(zh.trim().length).toBeGreaterThan(0);
      expect(en.trim().length).toBeGreaterThan(0);
      expect(extractPlaceholders(en)).toEqual(extractPlaceholders(zh));
    }
  });

  it('resolves locale priority (URL > storage > zh-CN default), persists, and notifies subscribers', () => {
    const storage = makeMemoryStorage();
    expect(resolveInitialLocale({ search: '', storage })).toBe('zh-CN');
    expect(resolveInitialLocale({ search: '?lang=en', storage })).toBe('en-US');
    expect(resolveInitialLocale({ search: '?locale=en-US', storage })).toBe('en-US');
    expect(normalizeLocale('zh-Hans')).toBe('zh-CN');
    expect(normalizeLocale('en-GB')).toBe('en-US');
    expect(normalizeLocale('fr-FR')).toBeNull();

    storage.setItem(LOCALE_STORAGE_KEY, 'en-US');
    expect(resolveInitialLocale({ search: '', storage })).toBe('en-US');
    expect(resolveInitialLocale({ search: '?lang=zh', storage })).toBe('zh-CN');

    const observed: string[] = [];
    const unsub = subscribeLocale((next) => observed.push(next));
    setLocale('zh-CN', storage);
    setLocale('en-US', storage);
    expect(getLocale()).toBe('en-US');
    expect(storage.getItem(LOCALE_STORAGE_KEY)).toBe('en-US');
    expect(toggleLocale(storage)).toBe('zh-CN');
    expect(observed).toContain('en-US');
    expect(observed).toContain('zh-CN');
    unsub();
  });

  it('interpolates parameters cleanly in both locales', () => {
    expect(t('hud.day', { day: 5 }, 'en-US')).toBe('Day 5');
    expect(t('hud.readyBoth', { units: 3, buildings: 2 }, 'zh-CN')).toBe('待命 3 · 可造 2');
    expect(t('hud.readyBoth', { units: 3, buildings: 2 }, 'en-US')).toBe('Ready 3 · Build 2');
    expect(t('codex.cost', { cost: '7,000' }, 'en-US')).toBe('Cost 7,000G');
  });

  it('localizes all factions, units, terrains, move types, weathers, COs, maps, and regions to English', () => {
    const hasCjk = /[\u4e00-\u9fff]/;

    const factions: FactionId[] = ['crimson', 'azure', 'amber', 'verdant', 'soot'];
    for (const f of factions) {
      expect(localizeFactionName(f, 'en-US')).not.toMatch(hasCjk);
      expect(localizeFactionName(f, 'zh-CN')).toMatch(hasCjk);
    }

    const units: UnitTypeId[] = [
      'INF', 'EXO', 'SCT', 'SUP', 'LT', 'HOV', 'WLK', 'LEV', 'HOW', 'KAT', 'FLK', 'GUN'
    ];
    for (const u of units) {
      expect(localizeUnitName(u, 'en-US')).not.toMatch(hasCjk);
    }

    const terrains: TerrainId[] = [
      'road', 'plain', 'forest', 'mountain', 'river', 'mud', 'drawbridge',
      'pipe_wall', 'pipe_seam', 'city', 'factory', 'airport', 'com_tower', 'hq'
    ];
    for (const tr of terrains) {
      expect(localizeTerrainName(tr, 'en-US')).not.toMatch(hasCjk);
    }

    const moveTypes: MoveType[] = ['INF', 'EXO', 'WALK', 'TREAD', 'WHEEL', 'HOVER', 'AIR'];
    for (const mt of moveTypes) {
      expect(localizeMoveType(mt, 'en-US')).not.toMatch(hasCjk);
    }

    const weathers: WeatherType[] = ['clear', 'acid_rain', 'thunderstorm', 'smog', 'blizzard', 'sandstorm'];
    for (const w of weathers) {
      expect(localizeWeatherName(w, 'en-US')).not.toMatch(hasCjk);
    }

    const cos: CoId[] = [
      'blaze', 'dolly', 'celine', 'noah', 'claudia', 'seven',
      'hilda', 'robin', 'ariel', 'cinder', 'cog', 'zero'
    ];
    for (const co of cos) {
      const info = localizeCoInfo(co, 'en-US');
      expect(info.name).not.toMatch(hasCjk);
      expect(info.copName).not.toMatch(hasCjk);
      expect(info.scopName).not.toMatch(hasCjk);
    }

    for (const map of BUILTIN_MAPS) {
      expect(localizeMapName(map.id, map.name, 'en-US')).not.toMatch(hasCjk);
    }

    for (const region of WORLD_ATLAS_REGIONS) {
      expect(localizeRegionName(region.id, region.name, 'en-US')).not.toMatch(hasCjk);
    }
  });
});
