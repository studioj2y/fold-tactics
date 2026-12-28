import type { CoId, FactionId, MoveType, TerrainId, UnitTypeId, WeatherType } from '../core/types';
import { CO_DEFS } from '../data/cos';
import { TERRAIN_DEFS } from '../data/terrain';
import { UNIT_DEFS } from '../data/units';
import type { LocaleId } from './types';

const EN_FACTIONS: Readonly<Record<FactionId, string>> = {
  crimson: 'Crimson Forge',
  azure: 'Azure Skyfleet',
  amber: 'Amber Guild',
  verdant: 'Verdant Watch',
  soot: 'Soot Syndicate'
};

const ZH_FACTIONS: Readonly<Record<FactionId, string>> = {
  crimson: '绯红联邦',
  azure: '蔚蓝同盟',
  amber: '琥珀共和',
  verdant: '苍翠议会',
  soot: '煤烟辛迪加'
};

const EN_UNITS: Readonly<Record<UnitTypeId, string>> = {
  INF: 'Assault Infantry',
  EXO: 'Heavy Exo',
  SCT: 'Recon Car',
  SUP: 'Supply Rig',
  LT: 'Light Tank',
  HOV: 'Hover Assault',
  WLK: 'Iron Walker',
  LEV: 'Behemoth Tank',
  HOW: 'Howitzer',
  KAT: 'Rocket Battery',
  FLK: 'Flak Cannon',
  GUN: 'Gunship'
};

const EN_TERRAINS: Readonly<Record<TerrainId, string>> = {
  road: 'Road / Bridge',
  plain: 'Plain',
  forest: 'Forest / Ruins',
  mountain: 'Mountain',
  river: 'River',
  mud: 'Marsh',
  drawbridge: 'Drawbridge',
  pipe_wall: 'Brass Pipe Wall',
  pipe_seam: 'Pipe Seam',
  city: 'City',
  factory: 'Factory',
  airport: 'Airport',
  com_tower: 'Com Tower',
  hq: 'HQ'
};

const ZH_MOVE_TYPES: Readonly<Record<MoveType, string>> = {
  INF: '步兵',
  EXO: '外骨骼',
  WALK: '步行',
  TREAD: '履带',
  WHEEL: '轮胎',
  HOVER: '气垫',
  AIR: '空中'
};

const EN_MOVE_TYPES: Readonly<Record<MoveType, string>> = {
  INF: 'INF',
  EXO: 'EXO',
  WALK: 'Walk',
  TREAD: 'Tread',
  WHEEL: 'Wheel',
  HOVER: 'Hover',
  AIR: 'Air'
};

const ZH_WEATHER: Readonly<Record<WeatherType, string>> = {
  clear: '晴朗',
  acid_rain: '酸雨',
  thunderstorm: '雷暴',
  smog: '煤烟',
  blizzard: '暴雪',
  sandstorm: '沙尘暴'
};

const EN_WEATHER: Readonly<Record<WeatherType, string>> = {
  clear: 'Clear',
  acid_rain: 'Acid Rain',
  thunderstorm: 'Storm',
  smog: 'Smog',
  blizzard: 'Blizzard',
  sandstorm: 'Sandstorm'
};

interface EnCoStrings {
  readonly name: string;
  readonly title: string;
  readonly copName: string;
  readonly scopName: string;
  readonly tagline: string;
}

const EN_COS: Readonly<Record<CoId, EnCoStrings>> = {
  blaze: {
    name: 'Blaze',
    title: 'Crimson Fist',
    copName: 'Iron Charge',
    scopName: 'Blazing Steel Soul!',
    tagline: 'Frontline armor & relentless momentum'
  },
  dolly: {
    name: 'Dolly',
    title: 'Drillbreaker',
    copName: 'Earth Upheaval',
    scopName: 'Pierce the Heavens!',
    tagline: 'Fortified lines & seismic drill strikes'
  },
  celine: {
    name: 'Celine',
    title: 'Blue Comet',
    copName: 'Low-Altitude Dash',
    scopName: 'Comet Barrage',
    tagline: 'High-speed air & hover strike ace'
  },
  noah: {
    name: 'Noah',
    title: 'Stormcaller',
    copName: 'Summon Squall',
    scopName: 'Tempest Wrath',
    tagline: 'Weather mastery & skyfleet shelter'
  },
  claudia: {
    name: 'Claudia',
    title: 'Golden Gear',
    copName: 'Rush Procurement',
    scopName: 'Capital Surge',
    tagline: 'War chest economy & rapid deployment'
  },
  seven: {
    name: 'Seven',
    title: 'Lucky Seven',
    copName: 'Roll the Dice',
    scopName: 'Wheel of Fortune',
    tagline: 'High-variance luck & daring gambits'
  },
  hilda: {
    name: 'Hilda',
    title: 'Silent Thunder',
    copName: 'Calibrated Salvo',
    scopName: 'Symphony of Shells',
    tagline: 'Long-range indirect fire precision'
  },
  robin: {
    name: 'Robin',
    title: 'Forest Fox',
    copName: 'Canopy Ambush',
    scopName: 'Night of a Hundred Foxes',
    tagline: 'Fog recon & woodland stealth specialist'
  },
  ariel: {
    name: 'Ariel',
    title: 'Field Secretary',
    copName: 'Tactical Briefing',
    scopName: 'White Feather Sortie',
    tagline: 'Balanced command & calm precision'
  },
  cinder: {
    name: 'Baron Cinder',
    title: 'Soot Baron',
    copName: 'Smog Curtain',
    scopName: 'Ashen Finale',
    tagline: 'Industrial smog & theatrical ambushes'
  },
  cog: {
    name: 'Madam Cog',
    title: 'Workshop Matron',
    copName: 'Field Repair',
    scopName: 'Clockwork Overdrive',
    tagline: 'Heavy machinery & relentless maintenance'
  },
  zero: {
    name: 'Zero',
    title: 'Old-Silicon Ghost',
    copName: 'Frequency Lock',
    scopName: 'Absolute Formula',
    tagline: 'Cold calculation & rail-gun supremacy'
  }
};

const EN_MAPS: Readonly<Record<string, string>> = {
  twin_crossings: 'Twin Crossings',
  rivet_outpost: 'Rivet Outpost',
  skyline_airfield: 'Skyline Airfield',
  brass_conduit: 'Brass Conduit',
  amber_canal: 'Amber Canal',
  emerald_canopy: 'Emerald Canopy',
  foundry_ring: 'Foundry Ring',
  iron_causeway: 'Iron Causeway',
  mist_switchyard: 'Mist Switchyard',
  soot_refinery: 'Soot Refinery',
  wind_plateau: 'Wind Plateau',
  cobalt_deltas: 'Cobalt Deltas',
  acid_basin: 'Acid Basin',
  paper_citadel: 'Paper Citadel',
  clockwork_pass: 'Clockwork Pass',
  thunder_mesa: 'Thunder Mesa',
  prologue_0_1: '0-1 · Rivet Rookie',
  prologue_0_2: '0-2 · Ironwall Line',
  prologue_0_3: '0-3 · Vanguard Crossing',
  campaign_1_1: '1-1 · Whispering Pines',
  campaign_1_2: '1-2 · Acid Bay Airfield',
  campaign_1_3: '1-3 · Brass Canal Wall',
  campaign_1_4: '1-4 · Amber Bog',
  campaign_2_1: '2-1 · Relay River Valley',
  campaign_2_2: '2-2 · Eastern Bastion',
  campaign_2_3: '2-3 · Frontline Causeway',
  campaign_2_4: '2-4 · Rail Behemoth Terminus'
};

const EN_REGIONS: Readonly<Record<string, string>> = {
  crimson_basin: 'Crimson Basin',
  verdant_woods: 'Verdant Mistwoods',
  azure_skies: 'Azure Skyport',
  amber_marsh: 'Amber Marshlands',
  soot_rail: 'Eastern Rail Belt'
};

export function localizeFactionName(faction: FactionId, locale: LocaleId): string {
  return locale === 'en-US' ? EN_FACTIONS[faction] : ZH_FACTIONS[faction];
}

export function localizeUnitName(unitId: UnitTypeId, locale: LocaleId): string {
  return locale === 'en-US' ? EN_UNITS[unitId] : UNIT_DEFS[unitId].name;
}

export function localizeTerrainName(terrainId: TerrainId, locale: LocaleId): string {
  return locale === 'en-US' ? EN_TERRAINS[terrainId] : TERRAIN_DEFS[terrainId].name;
}

export function localizeMoveType(moveType: MoveType, locale: LocaleId): string {
  return locale === 'en-US' ? EN_MOVE_TYPES[moveType] : ZH_MOVE_TYPES[moveType];
}

export function localizeWeatherName(weather: WeatherType, locale: LocaleId): string {
  return locale === 'en-US' ? EN_WEATHER[weather] : ZH_WEATHER[weather];
}

export function localizeCoInfo(coId: CoId, locale: LocaleId): {
  readonly name: string;
  readonly title: string;
  readonly copName: string;
  readonly scopName: string;
  readonly tagline: string;
} {
  if (locale === 'en-US') {
    return EN_COS[coId];
  }
  const def = CO_DEFS[coId];
  return {
    name: def.name,
    title: def.title,
    copName: def.copName,
    scopName: def.scopName,
    tagline: def.tagline
  };
}

export function localizeMapName(mapId: string, fallbackName: string, locale: LocaleId): string {
  if (locale === 'en-US') {
    return EN_MAPS[mapId] ?? fallbackName;
  }
  return fallbackName;
}

export function localizeRegionName(regionId: string, fallbackName: string, locale: LocaleId): string {
  if (locale === 'en-US') {
    return EN_REGIONS[regionId] ?? fallbackName;
  }
  return fallbackName;
}
