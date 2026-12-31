import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { BgmController, type AudioElementLike } from '../../src/audio/BgmController';
import { SoundBank } from '../../src/audio/SoundBank';
import {
  applyCommand,
  computeEnemyDangerZone,
  createInitialStateFromMap,
  evaluateCommandForUndo,
  hexDistance,
  popUndoEntry,
  pushUndoEntry,
  type MapSpec,
  type UndoEntry
} from '../../src/core';
import { CardstockMaterialLibrary, type CardstockDisposableBucket } from '../../src/render/CardstockMaterial';
import { buildHexTacticalOverlay } from '../../src/render/HexBoardMeshBuilder';
import {
  MATCH_SESSION_STORAGE_KEY,
  clearMatchSession,
  loadMatchSession,
  saveMatchSession
} from '../../src/ui/matchSessionSave';
import {
  DEFAULT_USER_PREFERENCES,
  loadUserPreferences,
  saveUserPreferences
} from '../../src/ui/userPreferences';

function makeMemoryStorage(throwOnSet = false): Storage {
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
    key(index: number) {
      return [...map.keys()][index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      if (throwOnSet) throw new Error('QuotaExceededError');
      map.set(key, value);
    }
  };
}

function makeTestMap(fogEnabled = false): MapSpec {
  const rows = [
    '. . . . . . .',
    '. . . . . . .',
    '. . . . . . .',
    'H . . . . . h',
    '. . . . . . .',
    '. . . . . . .',
    '. . . . . . .'
  ];
  return {
    id: 'm5_test_map',
    name: 'M5 测试沙盘',
    mode: 'skirmish',
    size: [7, 7],
    rows,
    fogEnabled,
    players: [
      { faction: 'crimson', cos: ['blaze', 'dolly'], funds: 5000, ai: null },
      { faction: 'azure', cos: ['celine', 'noah'], funds: 5000, ai: 'dionysus_v1' }
    ],
    units: [
      { type: 'INF', owner: 0, pos: [1, 3] },
      { type: 'LT', owner: 1, pos: [5, 3] },
      { type: 'HOW', owner: 1, pos: [6, 1] },
      { type: 'SUP', owner: 1, pos: [6, 5] }
    ]
  };
}

describe('M5.1 Mid-match auto-save & resume', () => {
  it('persists and restores valid match sessions, clears on victory, and survives corrupt/quota errors', () => {
    const storage = makeMemoryStorage();
    const state = createInitialStateFromMap(makeTestMap(false), 12345);

    const saved = saveMatchSession(
      {
        mapId: state.mapId,
        mapName: 'M5 测试沙盘',
        missionCode: '0-1',
        mode: 'campaign',
        opponentMode: 'ai',
        selectedCos: ['blaze', 'dolly'],
        state
      },
      storage,
      1700000000000
    );
    expect(saved).not.toBeNull();
    const loaded = loadMatchSession(storage);
    expect(loaded).not.toBeNull();
    expect(loaded!.mapId).toBe('m5_test_map');
    expect(loaded!.missionCode).toBe('0-1');
    expect(loaded!.day).toBe(1);
    expect(loaded!.state.units).toHaveLength(state.units.length);

    // Winning match auto-clears saved session
    const finished = { ...state, winner: 0 };
    expect(
      saveMatchSession(
        {
          mapId: state.mapId,
          mapName: 'M5 测试沙盘',
          mode: 'skirmish',
          opponentMode: 'ai',
          selectedCos: ['blaze', 'dolly'],
          state: finished
        },
        storage
      )
    ).toBeNull();
    expect(loadMatchSession(storage)).toBeNull();

    // Corrupt JSON is cleaned up safely
    storage.setItem(MATCH_SESSION_STORAGE_KEY, '{bad-json');
    expect(loadMatchSession(storage)).toBeNull();
    expect(storage.getItem(MATCH_SESSION_STORAGE_KEY)).toBeNull();

    // QuotaExceededError never throws
    const quotaStorage = makeMemoryStorage(true);
    expect(
      saveMatchSession(
        {
          mapId: state.mapId,
          mapName: 'M5 测试沙盘',
          mode: 'skirmish',
          opponentMode: 'ai',
          selectedCos: ['blaze', 'dolly'],
          state
        },
        quotaStorage
      )
    ).toBeNull();
    clearMatchSession(quotaStorage);
  });
});

describe('M5.2 Safe movement undo', () => {
  it('allows undoing pure Move/Wait in clear weather and clears on irreversible commands', () => {
    const state = createInitialStateFromMap(makeTestMap(false), 12345);
    const inf = state.units.find((u) => u.owner === 0)!;
    const moveCmd = {
      type: 'Move' as const,
      unitId: inf.id,
      path: [inf.pos, { x: 2, y: 3 }]
    };
    const res = applyCommand(state, moveCmd);
    const evalMove = evaluateCommandForUndo(state, res.state, moveCmd, res.events, 0);
    expect(evalMove.action).toBe('push');
    expect(evalMove.entry).toBeDefined();

    let stack: readonly UndoEntry[] = [];
    stack = pushUndoEntry(stack, evalMove.entry!);
    expect(stack).toHaveLength(1);
    const popped = popUndoEntry(stack);
    expect(popped.entry?.state).toBe(state);
    expect(popped.rest).toHaveLength(0);

    // EndTurn clears undo stack
    const endRes = applyCommand(res.state, { type: 'EndTurn' });
    const evalEnd = evaluateCommandForUndo(res.state, endRes.state, { type: 'EndTurn' }, endRes.events, 0);
    expect(evalEnd.action).toBe('clear');
  });

  it('clears undo stack when moving reveals new Fog of War tiles (anti-scouting exploit)', () => {
    const state = createInitialStateFromMap(makeTestMap(true), 12345);
    const inf = state.units.find((u) => u.owner === 0)!;

    // Moving east into fog reveals new tiles -> must clear undo
    const scoutCmd = {
      type: 'Move' as const,
      unitId: inf.id,
      path: [inf.pos, { x: 2, y: 3 }]
    };
    const scoutRes = applyCommand(state, scoutCmd);
    const evalScout = evaluateCommandForUndo(state, scoutRes.state, scoutCmd, scoutRes.events, 0);
    expect(evalScout.action).toBe('clear');
    expect(evalScout.reason).toBe('fog_revealed');

    // Waiting in place reveals zero new tiles -> still undoable
    const waitCmd = {
      type: 'Wait' as const,
      unitId: inf.id,
      path: [inf.pos]
    };
    const waitRes = applyCommand(state, waitCmd);
    const evalWait = evaluateCommandForUndo(state, waitRes.state, waitCmd, waitRes.events, 0);
    expect(evalWait.action).toBe('push');
  });
});

describe('M5.3 Enemy danger zone, 3D overlay, preferences, and audio volume sliders', () => {
  it('computes direct-fire + indirect-fire enemy danger zone while strictly honoring Fog of War', () => {
    const clearState = createInitialStateFromMap(makeTestMap(false), 12345);
    const fullDanger = computeEnemyDangerZone(clearState, 0);
    // LT + HOW count (SUP has no weapon -> excluded)
    expect(fullDanger.unitCount).toBe(2);
    expect(fullDanger.allCoords.length).toBeGreaterThan(10);

    // Focus ONLY on indirect HOW at (6,1): range is 2..3 from (6,1), never distance 1 or >3
    const how = clearState.units.find((u) => u.type === 'HOW')!;
    const howDanger = computeEnemyDangerZone(clearState, 0, how.id);
    expect(howDanger.unitCount).toBe(1);
    for (const c of howDanger.allCoords) {
      const d = hexDistance(how.pos, c);
      expect(d).toBeGreaterThanOrEqual(2);
      expect(d).toBeLessThanOrEqual(3);
    }

    // In Fog of War, distant enemies at x=5..6 are invisible to P0 at x=0..1 -> 0 leaked danger tiles!
    const fogState = createInitialStateFromMap(makeTestMap(true), 12345);
    const fogDanger = computeEnemyDangerZone(fogState, 0);
    expect(fogDanger.unitCount).toBe(0);
    expect(fogDanger.allCoords).toHaveLength(0);
  });

  it('batches dangerCoords into InstancedMesh overlays with skipGtao=true', () => {
    const bucket: CardstockDisposableBucket = { geometries: [], materials: [], textures: [] };
    const mats = new CardstockMaterialLibrary(bucket);
    const tiles = [
      { gx: 0, gy: 0, terrain: 'plain' as const },
      { gx: 1, gy: 0, terrain: 'plain' as const },
      { gx: 0, gy: 1, terrain: 'plain' as const },
      { gx: 1, gy: 1, terrain: 'plain' as const }
    ];
    const group = buildHexTacticalOverlay({
      cols: 2,
      rows: 2,
      tiles,
      overlay: {
        reachableCoords: [],
        attackableCoords: [],
        zocCoords: [],
        pathCoords: [],
        dangerCoords: [
          { x: 0, y: 0 },
          { x: 1, y: 0 },
          { x: 1, y: 1 }
        ]
      },
      mats,
      bucket
    });

    const dangerInsts: THREE.InstancedMesh[] = [];
    group.traverse((o) => {
      if ((o as THREE.InstancedMesh).isInstancedMesh && o.userData.overlayKind === 'danger_zone') {
        expect(o.userData.skipGtao).toBe(true);
        dangerInsts.push(o as THREE.InstancedMesh);
      }
    });
    expect(dangerInsts).toHaveLength(2);
    expect(dangerInsts[0]!.count).toBe(3);
  });

  it('persists user preferences and wires independent BGM/SFX volume sliders', () => {
    const storage = makeMemoryStorage();
    expect(loadUserPreferences(storage)).toEqual(DEFAULT_USER_PREFERENCES);
    saveUserPreferences(
      {
        bgmVolume: 0.45,
        sfxVolume: 0.65,
        audioMuted: false,
        qualityPreset: 'eco',
        combatCutaway: false,
        battleCameraMode: 'dramatic_only',
        battleAnimationMode: 'off'
      },
      storage
    );
    expect(loadUserPreferences(storage)).toEqual({
      bgmVolume: 0.45,
      sfxVolume: 0.65,
      audioMuted: false,
      qualityPreset: 'eco',
      combatCutaway: false,
      battleCameraMode: 'dramatic_only',
      battleAnimationMode: 'off'
    });

    // BgmController volume scale updates active audio element live
    const fakeAudio: AudioElementLike = {
      src: '',
      loop: true,
      volume: 0,
      muted: false,
      currentTime: 0,
      paused: false,
      play() {},
      pause() {}
    };
    const bgm = new BgmController({
      maxVolume: 0.4,
      fadeMs: 0,
      autoTick: false,
      createAudio: () => fakeAudio
    });
    bgm.unlock();
    bgm.setTrack('bgm_frontline');
    expect(fakeAudio.volume).toBeCloseTo(0.4, 4);
    bgm.setVolumeScale(0.5);
    expect(fakeAudio.volume).toBeCloseTo(0.2, 4);
    bgm.dispose();

    // SoundBank volume updates master gain live
    let recordedGain = -1;
    const bank = new SoundBank(() => ({
      state: 'running',
      currentTime: 0,
      sampleRate: 44100,
      destination: {},
      resume: async () => {},
      createGain: () => ({
        gain: {
          setValueAtTime: (v: number) => {
            recordedGain = v;
          },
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
      createBuffer: (_c, len) => ({ getChannelData: () => new Float32Array(len) }),
      createBufferSource: () => ({ buffer: null, connect: () => {}, start: () => {}, stop: () => {} })
    }));
    bank.unlock();
    bank.setVolume(0.5);
    expect(recordedGain).toBeCloseTo(0.175, 4);
    bank.dispose();
  });
});
