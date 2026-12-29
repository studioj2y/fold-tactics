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

interface EnCoCombatDetails {
  readonly vehicleName: string;
  readonly vehicleTraitDesc: string;
  readonly d2dDesc: string;
  readonly copDesc: string;
  readonly scopDesc: string;
}

const EN_CO_COMBAT: Readonly<Record<CoId, EnCoCombatDetails>> = {
  blaze: {
    vehicleName: 'Crimson Baron',
    vehicleTraitDesc: 'Direct attacks knock targets back 1 hex (+15 HP wall slam if blocked)',
    d2dDesc: 'Direct ATK +10%, counterattacks at min 8 HP; Indirect ATK -10%, range -1',
    copDesc: 'Direct ATK +10% more; direct units gain +1 Move',
    scopDesc: 'Direct ATK +30% more, +2 Move; direct kills grant 1 extra action per turn'
  },
  dolly: {
    vehicleName: 'Heavenly Drill',
    vehicleTraitDesc: 'Deals 2× base damage against Brass Pipe Seams',
    d2dDesc: 'Tread/Walk enter Mountains (cost 2), ground enters Marsh (cost 1); +15% ATK/DEF in Mountains/Marsh, +12% DEF elsewhere',
    copDesc: 'Raises up to 3 empty plain/road hexes within 2 hexes into Mountain cover',
    scopDesc: 'Bores straight toward enemy lines, turning terrain to Marsh and dealing 40 HP along the line'
  },
  celine: {
    vehicleName: 'Azure Falcon',
    vehicleTraitDesc: '7 Move and zero daily idle fuel upkeep',
    d2dDesc: 'Hover/Air ATK +15%, Air 0 upkeep, Hover ignores ZOC; Tread/Walk ATK -10%',
    copDesc: 'Hover & Air gain +1 Move and +10% ATK',
    scopDesc: 'Hover & Air gain +2 Move, +25% ATK, and deal 10 HP splash to adjacent enemies'
  },
  noah: {
    vehicleName: 'Cloud Throne',
    vehicleTraitDesc: 'Flak base damage capped at 60; allies within 3 hexes +15% ATK/DEF, enemy Indirect range -1',
    d2dDesc: '+7% ATK in non-clear weather; immune to weather penalties',
    copDesc: 'Summons 2 days of Acid Rain; enemy ATK -10%',
    scopDesc: 'Summons 2 days of Storm (enemy Air -2 Move / -15% ATK) and strikes all enemies for -20 HP'
  },
  claudia: {
    vehicleName: 'Bullion Express',
    vehicleTraitDesc: '+10% self DEF; resupplies and heals adjacent allies +1 HP at turn start',
    d2dDesc: 'Unit cost -15%; non-CO losses refund 20% cost; all unit ATK -5%',
    copDesc: 'Empty owned Cities can also deploy discounted ground units this turn',
    scopDesc: 'All units heal +20 HP; +5% ATK per 2,000G funds on hand (up to +40%)'
  },
  seven: {
    vehicleName: 'High Roller',
    vehicleTraitDesc: 'Active fire gains +25% crit firepower when luck roll is 7 or higher',
    d2dDesc: 'All units +12% ATK/DEF; attack luck range widens to -8 ~ +18',
    copDesc: 'Rolls 1–6 for a gamble effect (damage surge, haste, bounty, or all-around boost)',
    scopDesc: 'Spins the 3-slot Fortune Wheel (Golden Rain / All-In Charge / 777 Max-Luck Jackpot)'
  },
  hilda: {
    vehicleName: 'Skyward Ear',
    vehicleTraitDesc: 'Minimum range drops to 1, allowing point-blank direct fire',
    d2dDesc: 'Indirect ATK +20% and max range +1; all units +8% DEF',
    copDesc: 'Indirect units gain +1 more range and +10% ATK',
    scopDesc: 'Indirect units gain +2 more range, +20% ATK, and ignore half of terrain defense stars'
  },
  robin: {
    vehicleName: 'Gale Fox',
    vehicleTraitDesc: '6 Move; entering Forests costs only 1 Move',
    d2dDesc: 'All units ignore ZOC; +20% ATK/DEF and -30% counter damage in Forests; +5% ATK/DEF elsewhere',
    copDesc: 'Units in Forests gain +30% ATK, +20% DEF, and take zero counterattack damage',
    scopDesc: 'All units gain +1 Move, +20% ATK, and halve counterattack damage'
  },
  ariel: {
    vehicleName: 'White Feather',
    vehicleTraitDesc: 'Resupplies adjacent allies at turn start; self & adjacent allies have min +5 luck',
    d2dDesc: 'All units 0~19 luck; infantry capture speed +20%; all units -5% DEF',
    copDesc: 'Grants +2,000G war funds immediately and raises army luck to 10~29 this turn',
    scopDesc: 'All units gain +1 Move and surge to 20~49 luck this turn'
  },
  cinder: {
    vehicleName: 'Soot Citadel',
    vehicleTraitDesc: 'Enemies within 2 hexes suffer -15% ATK and -15% DEF',
    d2dDesc: '+7% ATK in Fog or Smog weather',
    copDesc: 'Summons 2 days of Smog, cutting enemy Indirect range by -1',
    scopDesc: 'Summons 2 days of Smog, halving enemy fuel and scorching all enemies for -10 HP'
  },
  cog: {
    vehicleName: 'Motherworks',
    vehicleTraitDesc: 'Repairs adjacent allies +1 HP for free at turn start',
    d2dDesc: 'Factories repair +3 HP/turn; +12% ATK / +15% DEF; unit cost +10%',
    copDesc: 'Newly deployed units can act immediately on the turn they are built',
    scopDesc: 'Each empty owned Factory deploys a free 7 HP Light Tank ready to act immediately'
  },
  zero: {
    vehicleName: 'Tower of Babel',
    vehicleTraitDesc: 'Heavy 13,000G command hull with elite +10% ATK/DEF',
    d2dDesc: 'Own attack luck fixed at 9, enemy luck fixed at 0; precision trim -10% ATK / -12% DEF',
    copDesc: 'Own attacks take zero counterattack damage this turn',
    scopDesc: 'All units +25% ATK; enemies suffer -2 Move next turn'
  }
};

const EN_TAG_SYNERGIES: Readonly<Record<string, string>> = {
  'cinder+cog': 'Soot Empire',
  'cinder+zero': 'Ashen Curtain',
  'cog+zero': 'Clockwork Oracle',
  'ariel+blaze': 'Feather & Fist',
  'ariel+zero': 'Fated Gambit',
  'blaze+dolly': 'Blazing Drill',
  'blaze+hilda': 'Thunder & Iron',
  'hilda+robin': 'Voice of the Woods',
  'ariel+celine': 'White Plume Sky',
  'ariel+claudia': 'Golden Seal',
  'ariel+hilda': 'Calibrated Notes',
  'blaze+seven': 'Iron All-In',
  'celine+hilda': 'Hawk-Eye Barrage',
  'celine+noah': 'Storm Wings',
  'celine+robin': 'Gale & Lightning',
  'claudia+dolly': 'Heavy Industry Pact',
  'claudia+seven': 'House Takes All',
  'dolly+noah': 'Earth & Skyfall',
  'hilda+noah': 'Thunder Salvo',
  'robin+seven': 'Ambush Roulette'
};

export function localizeCoCombatDetails(coId: CoId, locale: LocaleId): EnCoCombatDetails {
  if (locale === 'en-US') {
    return EN_CO_COMBAT[coId];
  }
  const def = CO_DEFS[coId];
  return {
    vehicleName: def.vehicleName,
    vehicleTraitDesc: def.vehicleTraitDesc,
    d2dDesc: def.d2dDesc,
    copDesc: def.copDesc,
    scopDesc: def.scopDesc
  };
}

export function localizeTagSynergyName(
  coA: CoId,
  coB: CoId | null,
  fallbackName: string,
  locale: LocaleId
): string {
  if (locale !== 'en-US') {
    return fallbackName;
  }
  if (!coB || coA === coB) {
    return 'Sync';
  }
  const pair = [coA, coB].sort().join('+');
  return EN_TAG_SYNERGIES[pair] ?? 'Dual Tag';
}

export function localizeBossName(name: string, locale: LocaleId): string {
  if (locale !== 'en-US') return name;
  if (name.includes('雷鸣')) return 'Thunderbolt Rail Behemoth';
  return name;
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
