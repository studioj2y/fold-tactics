import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { createInitialStateFromMap } from '../../src/core/engine';
import type { GameState } from '../../src/core/types';
import { maskStateForViewer } from '../../src/core/vision';
import { CAMPAIGN_MAPS, SKIRMISH_MAPS, getBuiltinMap } from '../../src/data/maps';
import { MISSION_BRIEFINGS } from '../../src/data/missionBriefings';
import {
  TERRAIN_MINIMAP_PALETTE,
  evaluateMissionChecklist,
  formatChecklistPillSummary,
  getForceSummary,
  getMissionBriefing,
  getMissionHazardTags,
  parseMapSymbolGrid
} from '../../src/ui/missionBriefing';

describe('missionBriefings & missionBriefing helpers', () => {
  it('provides a complete briefing with in-bounds hotspots for all 11 campaign/prologue maps', () => {
    expect(CAMPAIGN_MAPS).toHaveLength(11);

    for (const mapSpec of CAMPAIGN_MAPS) {
      const briefing = getMissionBriefing(mapSpec.id);
      expect(briefing, `Missing briefing for ${mapSpec.id}`).not.toBeNull();
      expect(briefing?.mapId).toBe(mapSpec.id);
      expect(briefing?.title.trim().length).toBeGreaterThan(0);
      expect(briefing?.subtitle.trim().length).toBeGreaterThan(0);
      expect(briefing?.commandNote.trim().length).toBeGreaterThan(0);
      expect(briefing?.tacticalTips.length).toBeGreaterThanOrEqual(2);
      expect(briefing?.hotspots.length).toBeGreaterThanOrEqual(3);

      const [width, height] = mapSpec.size;
      for (const hotspot of briefing?.hotspots ?? []) {
        const [x, y] = hotspot.coord;
        expect(x, `${mapSpec.id} hotspot ${hotspot.label} x out of bounds`).toBeGreaterThanOrEqual(0);
        expect(x, `${mapSpec.id} hotspot ${hotspot.label} x out of bounds`).toBeLessThan(width);
        expect(y, `${mapSpec.id} hotspot ${hotspot.label} y out of bounds`).toBeGreaterThanOrEqual(0);
        expect(y, `${mapSpec.id} hotspot ${hotspot.label} y out of bounds`).toBeLessThan(height);
        expect(hotspot.label.trim().length).toBeGreaterThan(0);
        expect(hotspot.detail.trim().length).toBeGreaterThan(0);
      }
    }

    for (const skirmish of SKIRMISH_MAPS) {
      expect(getMissionBriefing(skirmish.id)).toBeNull();
    }
  });

  it('isolates cg_act2_white_feather.webp strictly to campaign_2_3 and attaches act CGs accurately', () => {
    const campaignIds = CAMPAIGN_MAPS.map((m) => m.id);
    const idx23 = campaignIds.indexOf('campaign_2_3');
    expect(idx23).toBeGreaterThan(0);

    for (let i = 0; i < campaignIds.length; i++) {
      const id = campaignIds[i]!;
      const briefing = MISSION_BRIEFINGS[id];
      expect(briefing).toBeDefined();
      if (i < idx23) {
        expect(briefing?.cgBanner?.imageUrl ?? '').not.toContain('cg_act2_white_feather');
      }
    }

    expect(MISSION_BRIEFINGS.campaign_1_1?.cgBanner?.imageUrl).toBe(
      '/assets/briefing/cg_act1_mist_outpost.webp'
    );
    expect(MISSION_BRIEFINGS.campaign_2_3?.cgBanner?.imageUrl).toBe(
      '/assets/briefing/cg_act2_white_feather.webp'
    );
    expect(MISSION_BRIEFINGS.campaign_2_4?.cgBanner?.imageUrl).toBe(
      '/assets/briefing/cg_act2_rail_behemoth.webp'
    );

    for (const briefing of Object.values(MISSION_BRIEFINGS)) {
      if (briefing.cgBanner) {
        const assetPath = path.join(
          process.cwd(),
          'public',
          briefing.cgBanner.imageUrl.replace(/^\//, '')
        );
        expect(fs.existsSync(assetPath), `Missing briefing CG plate: ${assetPath}`).toBe(true);
      }
    }
  });

  it('derives hazard tags, force summaries, and warm-paper minimap grids without #000000', () => {
    for (const color of Object.values(TERRAIN_MINIMAP_PALETTE)) {
      expect(color.toLowerCase()).not.toBe('#000000');
    }

    const map11 = getBuiltinMap('campaign_1_1');
    const tags11 = getMissionHazardTags(map11).map((t) => t.id);
    expect(tags11).toContain('fog');
    expect(tags11).toContain('com_tower');
    expect(tags11).toContain('turn_limit');
    expect(tags11).toContain('tag_enabled');

    const map12 = getBuiltinMap('campaign_1_2');
    const tags12 = getMissionHazardTags(map12).map((t) => t.id);
    expect(tags12).toContain('fog');
    expect(tags12).toContain('weather_acid_rain');
    expect(tags12).toContain('mud');

    const map13 = getBuiltinMap('campaign_1_3');
    const tags13 = getMissionHazardTags(map13).map((t) => t.id);
    expect(tags13).toContain('fog');
    expect(tags13).toContain('weather_smog');
    expect(tags13).toContain('pipe_seam');

    const map24 = getBuiltinMap('campaign_2_4');
    const tags24 = getMissionHazardTags(map24).map((t) => t.id);
    expect(tags24).toContain('rail_boss');

    const force24 = getForceSummary(map24);
    expect(force24.ally.faction).toBe('crimson');
    expect(force24.ally.cos).toEqual(['blaze', 'ariel']);
    expect(force24.ally.unitCount).toBe(9);
    expect(force24.enemy.unitCount).toBe(8);
    expect(force24.hasAirUnits).toBe(true);
    expect(force24.hasIndirectUnits).toBe(true);

    for (const mapSpec of CAMPAIGN_MAPS) {
      const grid = parseMapSymbolGrid(mapSpec);
      expect(grid).toHaveLength(mapSpec.size[1]);
      for (const row of grid) {
        expect(row).toHaveLength(mapSpec.size[0]);
        for (const cell of row) {
          expect(cell.color.toLowerCase()).not.toBe('#000000');
        }
      }
    }
  });

  it('evaluates live checklist items across survive, capture, pipe seam, com tower, rail boss & S-rank pace', () => {
    // 1. 0-2 Survive 6 days
    const map02 = getBuiltinMap('prologue_0_2');
    const state02 = createInitialStateFromMap(map02);
    const items02 = evaluateMissionChecklist(state02, map02);
    const surviveItem = items02.find((i) => i.id === 'survive_days');
    expect(surviveItem?.status).toBe('in_progress');
    expect(surviveItem?.coord).toEqual({ x: 0, y: 1 });
    const pace02 = items02.find((i) => i.id === 's_rank_pace');
    expect(pace02?.status).toBe('in_progress');

    // 2. 1-3 Pipe seams intact -> damaged -> destroyed
    const map13 = getBuiltinMap('campaign_1_3');
    const state13 = createInitialStateFromMap(map13);
    const items13Initial = evaluateMissionChecklist(state13, map13);
    const seamInitial = items13Initial.find((i) => i.id === 'pipe_seams');
    expect(seamInitial?.status).toBe('pending');
    expect(seamInitial?.coord).toEqual({ x: 8, y: 3 });

    const damagedTiles13 = state13.tiles.map((row, y) =>
      row.map((tile, x) => (x === 8 && y === 3 ? { ...tile, seamHp: 45 } : tile))
    );
    const items13Damaged = evaluateMissionChecklist(
      { ...state13, tiles: damagedTiles13 },
      map13
    );
    expect(items13Damaged.find((i) => i.id === 'pipe_seams')?.status).toBe('in_progress');

    const clearedTiles13 = state13.tiles.map((row) =>
      row.map((tile) =>
        tile.terrain === 'pipe_seam'
          ? { terrain: 'plain' as const, owner: null, captureProgress: 0 }
          : tile
      )
    );
    const items13Cleared = evaluateMissionChecklist(
      { ...state13, tiles: clearedTiles13 },
      map13
    );
    expect(items13Cleared.find((i) => i.id === 'pipe_seams')?.status).toBe('done');

    // 3. 2-1 Com towers + over parDays pace tracking
    const map21 = getBuiltinMap('campaign_2_1');
    const state21 = createInitialStateFromMap(map21);
    const ownedTowersTiles = state21.tiles.map((row) =>
      row.map((tile) => (tile.terrain === 'com_tower' ? { ...tile, owner: 0 } : tile))
    );
    const overParState21: GameState = {
      ...state21,
      day: 11,
      tiles: ownedTowersTiles
    };
    const items21 = evaluateMissionChecklist(overParState21, map21);
    expect(items21.find((i) => i.id === 'com_towers')?.status).toBe('done');
    expect(items21.find((i) => i.id === 's_rank_pace')?.status).toBe('failed');

    // 4. 2-4 Rail boss turret HP, station distance & victory/escape states
    const map24 = getBuiltinMap('campaign_2_4');
    const state24 = createInitialStateFromMap(map24);
    const items24 = evaluateMissionChecklist(state24, map24);
    const turretItem = items24.find((i) => i.id === 'rail_boss_turret');
    const stationItem = items24.find((i) => i.id === 'rail_boss_station');
    expect(turretItem?.status).toBe('in_progress');
    expect(turretItem?.detail).toContain('99/99 HP');
    expect(turretItem?.coord).toEqual({ x: 22, y: 5 });
    expect(stationItem?.status).toBe('in_progress');
    expect(stationItem?.coord).toEqual({ x: 2, y: 5 });

    const escapedState24: GameState = {
      ...state24,
      winner: 1,
      winReason: 'boss_escaped'
    };
    const escapedItems24 = evaluateMissionChecklist(escapedState24, map24);
    expect(escapedItems24.find((i) => i.id === 'rail_boss_station')?.status).toBe('failed');
    expect(escapedItems24.find((i) => i.id === 'rail_boss_turret')?.status).toBe('failed');

    const wonState24: GameState = {
      ...state24,
      day: 7,
      winner: 0,
      winReason: 'boss_destroyed',
      boss: state24.boss
        ? {
            ...state24.boss,
            parts: [
              state24.boss.parts[0],
              state24.boss.parts[1],
              { ...state24.boss.parts[2], hp: 0 }
            ]
          }
        : null
    };
    const wonItems24 = evaluateMissionChecklist(wonState24, map24);
    expect(wonItems24.find((i) => i.id === 'rail_boss_turret')?.status).toBe('done');
    expect(wonItems24.find((i) => i.id === 'rail_boss_station')?.status).toBe('done');
    expect(wonItems24.find((i) => i.id === 's_rank_pace')?.status).toBe('done');
  });

  it('marks turn_limit, capture_or_rout, and rail_boss_station as failed on early defeat and formats pill summary', () => {
    // Early rout defeat on 1-1 before turnLimitDays should fail both capture_or_rout and turn_limit
    const map11 = getBuiltinMap('campaign_1_1');
    const state11 = createInitialStateFromMap(map11);
    const earlyDefeat11: GameState = {
      ...state11,
      day: 3,
      winner: 1,
      winReason: 'rout'
    };
    const defeatItems11 = evaluateMissionChecklist(earlyDefeat11, map11);
    expect(defeatItems11.find((i) => i.id === 'capture_or_rout')?.status).toBe('failed');
    expect(defeatItems11.find((i) => i.id === 'turn_limit')?.status).toBe('failed');
    expect(defeatItems11.find((i) => i.id === 's_rank_pace')?.status).toBe('failed');

    // Early hq_captured defeat on 2-4 should also fail rail_boss_station (not linger in_progress)
    const map24 = getBuiltinMap('campaign_2_4');
    const state24 = createInitialStateFromMap(map24);
    const earlyDefeat24: GameState = {
      ...state24,
      day: 4,
      winner: 1,
      winReason: 'hq_captured'
    };
    const defeatItems24 = evaluateMissionChecklist(earlyDefeat24, map24);
    expect(defeatItems24.find((i) => i.id === 'rail_boss_turret')?.status).toBe('failed');
    expect(defeatItems24.find((i) => i.id === 'rail_boss_station')?.status).toBe('failed');
    expect(defeatItems24.find((i) => i.id === 's_rank_pace')?.status).toBe('failed');

    // formatChecklistPillSummary excludes pace row and tracks done/total objective counts
    const initialSummary11 = formatChecklistPillSummary(state11, map11);
    expect(initialSummary11).toEqual({
      code: '1-1',
      doneCount: 0,
      totalCount: 3,
      label: '1-1 要务 0/3'
    });

    const towersCapturedTiles11 = state11.tiles.map((row) =>
      row.map((tile) => (tile.terrain === 'com_tower' ? { ...tile, owner: 0 } : tile))
    );
    const partialSummary11 = formatChecklistPillSummary(
      { ...state11, tiles: towersCapturedTiles11 },
      map11
    );
    expect(partialSummary11).toEqual({
      code: '1-1',
      doneCount: 1,
      totalCount: 3,
      label: '1-1 要务 1/3'
    });
  });

  it('uses fog-aware enemy wording instead of claiming 0 enemies left under fog masking', () => {
    const map11 = getBuiltinMap('campaign_1_1');
    const state11 = createInitialStateFromMap(map11);

    // 1. Initial fog-masked view spots only the exposed forward scout (1 of 5 enemies)
    const maskedInitial = maskStateForViewer(state11, 0);
    expect(maskedInitial.units.filter((u) => u.owner !== 0)).toHaveLength(1);
    const spottedItems = evaluateMissionChecklist(maskedInitial, map11);
    const spottedCapture = spottedItems.find((i) => i.id === 'capture_or_rout');
    expect(spottedCapture?.status).toBe('in_progress');
    expect(spottedCapture?.detail).toContain('视野内敌军 1 支（迷雾隐藏未知伏兵）');

    // 2. When 0 enemy units are spotted inside fog, never falsely claim "敌军残存 0 支"
    const withdrawnState: GameState = {
      ...state11,
      units: state11.units.map((u) =>
        u.owner === 0 ? { ...u, pos: { x: 1, y: 8 } } : u
      )
    };
    const maskedZeroSpotted = maskStateForViewer(withdrawnState, 0);
    expect(maskedZeroSpotted.units.filter((u) => u.owner !== 0)).toHaveLength(0);

    const maskedItems = evaluateMissionChecklist(maskedZeroSpotted, map11);
    const captureItem = maskedItems.find((i) => i.id === 'capture_or_rout');
    expect(captureItem?.status).toBe('in_progress');
    expect(captureItem?.detail).not.toContain('敌军残存 0 支');
    expect(captureItem?.detail).toContain('敌军隐蔽于迷雾中（需侦察点亮）');
  });
});
