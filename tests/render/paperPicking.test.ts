import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createInitialStateFromMap } from '../../src/core/engine';
import { HEX_SLAB_HEIGHT, hexToWorld } from '../../src/render/hexGeometry';
import {
  computePeekBuildingCoords,
  isTallOccluderTerrain,
  pickPaperGrid,
  sampleAlphaMask64,
  type UnitPickQuad,
  type UnitPickTarget3D
} from '../../src/render/PaperPicking';

function makeSolidMaskHex(fillRect?: { minU: number; maxU: number; minV: number; maxV: number }): string {
  const bits: number[] = [];
  for (let y = 0; y < 64; y++) {
    const v = (y + 0.5) / 64;
    for (let x = 0; x < 64; x++) {
      const u = (x + 0.5) / 64;
      const inside = !fillRect || (u >= fillRect.minU && u <= fillRect.maxU && v >= fillRect.minV && v <= fillRect.maxV);
      bits.push(inside ? 1 : 0);
    }
  }
  let hex = '';
  for (let i = 0; i < 4096; i += 4) {
    hex += ((bits[i]! << 3) | (bits[i + 1]! << 2) | (bits[i + 2]! << 1) | bits[i + 3]!).toString(16);
  }
  return hex;
}

function makeHexUnitQuad(
  gx: number,
  gy: number,
  cols: number,
  rows: number,
  opts?: { maskHex?: string; isAirborne?: boolean; height?: number; yBase?: number }
): UnitPickQuad {
  const { wx, wz } = hexToWorld(gx, gy, cols, rows);
  const tilt = -22 * (Math.PI / 180);
  return {
    coord: { x: gx, y: gy },
    center: new THREE.Vector3(wx, opts?.yBase ?? HEX_SLAB_HEIGHT + 0.018, wz),
    right: new THREE.Vector3(1, 0, 0),
    up: new THREE.Vector3(0, Math.cos(tilt), Math.sin(tilt)).normalize(),
    halfWidth: 0.44,
    height: opts?.height ?? 0.72,
    maskHex: opts?.maskHex ?? makeSolidMaskHex(),
    isAirborne: opts?.isAirborne ?? false
  };
}

function makeUnitBox3D(
  gx: number,
  gy: number,
  cols: number,
  rows: number,
  opts?: { isAirborne?: boolean; height?: number; yBase?: number }
): UnitPickTarget3D {
  const { wx, wz } = hexToWorld(gx, gy, cols, rows);
  const h = opts?.height ?? 0.45;
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.48, h, 0.48), new THREE.MeshBasicMaterial());
  mesh.position.set(wx, (opts?.yBase ?? HEX_SLAB_HEIGHT + 0.018) + h * 0.5, wz);
  mesh.updateMatrixWorld(true);
  return {
    coord: { x: gx, y: gy },
    object: mesh,
    isAirborne: opts?.isAirborne ?? false
  };
}

describe('PaperPicking Pointy-Top Hex 3-layer anti-occlusion & Dual-South Peek', () => {
  it('decodes 64x64 hex alpha mask with PNG top-to-bottom U/V orientation', () => {
    const topLeftOnly = makeSolidMaskHex({ minU: 0, maxU: 0.25, minV: 0, maxV: 0.25 });
    expect(sampleAlphaMask64(topLeftOnly, 0.1, 0.1)).toBe(true);
    expect(sampleAlphaMask64(topLeftOnly, 0.9, 0.9)).toBe(false);
    expect(sampleAlphaMask64(topLeftOnly, -0.1, 0.5)).toBe(false);
  });

  it('Layer A locks command-mode picking to hex board surface and allows valid airborne GUN 3D hit exception', () => {
    const cols = 10;
    const rows = 8;
    const gun3d = makeUnitBox3D(5, 3, cols, rows, { isAirborne: true, yBase: 0.52, height: 0.35 });
    const frontTank3d = makeUnitBox3D(5, 4, cols, rows);

    const dir = new THREE.Vector3(0, -Math.sin((46 * Math.PI) / 180), -Math.cos((46 * Math.PI) / 180)).normalize();
    const targetHex = hexToWorld(5, 3, cols, rows);
    const targetGround = new THREE.Vector3(targetHex.wx, HEX_SLAB_HEIGHT, targetHex.wz);
    const groundRay = new THREE.Ray(targetGround.clone().sub(dir.clone().multiplyScalar(10)), dir);

    const hitMove = pickPaperGrid(groundRay, {
      cols,
      rows,
      modeHint: 'unit_selected',
      validTargetKeys: new Set(['5,3']),
      unitTargets3D: [frontTank3d, gun3d]
    });
    expect(hitMove).toEqual({ x: 5, y: 3 });

    // Ray passing through airborne GUN mesh at (5,3) above empty north hex (4,2)
    const gunMid = gun3d.object.position.clone();
    const gunRay = new THREE.Ray(gunMid.clone().sub(dir.clone().multiplyScalar(10)), dir);

    const hitGun = pickPaperGrid(gunRay, {
      cols,
      rows,
      modeHint: 'aiming',
      validTargetKeys: new Set(['5,3']),
      unitTargets3D: [frontTank3d, gun3d]
    });
    expect(hitGun).toEqual({ x: 5, y: 3 });

    // Unlisted validTargetKeys -> GUN must not hijack surface hex
    const unlisted = pickPaperGrid(gunRay, {
      cols,
      rows,
      modeHint: 'action_menu',
      validTargetKeys: new Set(),
      unitTargets3D: [frontTank3d, gun3d]
    });
    expect(unlisted).not.toEqual({ x: 5, y: 3 });
  });

  it('Layer B casts against 3D unit meshes and protects back-row hex core footprint (localDist <= 0.34)', () => {
    const cols = 10;
    const rows = 8;
    const dir = new THREE.Vector3(0, -Math.sin((46 * Math.PI) / 180), -Math.cos((46 * Math.PI) / 180)).normalize();
    const backHex = hexToWorld(5, 3, cols, rows);
    const backCore = new THREE.Vector3(backHex.wx, HEX_SLAB_HEIGHT + 0.018, backHex.wz);
    const ray = new THREE.Ray(backCore.clone().sub(dir.clone().multiplyScalar(10)), dir);

    const back3d = makeUnitBox3D(5, 3, cols, rows);
    const pickedDirect = pickPaperGrid(ray, {
      cols,
      rows,
      modeHint: 'idle',
      unitTargets3D: [back3d]
    });
    expect(pickedDirect).toEqual({ x: 5, y: 3 });

    // Even if a tall front SE quad extends into the ray, back-row hex core guard selects (5,3)
    const frontQuad = makeHexUnitQuad(5, 4, cols, rows, {
      height: 1.1,
      maskHex: makeSolidMaskHex()
    });
    const pickedOverFront = pickPaperGrid(ray, {
      cols,
      rows,
      modeHint: 'idle',
      unitQuads: [frontQuad, makeHexUnitQuad(5, 3, cols, rows)]
    });
    expect(pickedOverFront).toEqual({ x: 5, y: 3 });
  });

  it('Layer C computes Dual-South (SW and SE at gy+1) Cardstock Peek coordinates behind tall terrain', () => {
    const state = createInitialStateFromMap(
      {
        id: 'peek_test',
        name: 'peek_test',
        mode: 'skirmish',
        size: [4, 4],
        rows: ['. . . .', 'H F ^ .', '. T T .', '. c . h'],
        players: [
          { faction: 'crimson', cos: ['blaze', 'dolly'], funds: 0, ai: null },
          { faction: 'azure', cos: ['noah', 'celine'], funds: 0, ai: null }
        ],
        units: [
          // (1,0) even row: SW=(0,1) HQ and SE=(1,1) Factory! Both tall occluders!
          { type: 'LT', owner: 0, pos: [1, 0], hp: 100 },
          // (2,1) odd row: SW=(2,2) forest and SE=(3,2) plain
          { type: 'INF', owner: 0, pos: [2, 1], hp: 100 }
        ]
      },
      1
    );
    const stateWithLoaded = {
      ...state,
      units: [
        ...state.units,
        {
          id: 'cargo_1',
          type: 'SCT' as const,
          owner: 1,
          pos: { x: 1, y: 2 },
          hp: 100,
          fuel: 80,
          ammo: null,
          acted: false,
          cargoIds: [],
          loadedInId: 'sup_1'
        }
      ]
    };
    expect(isTallOccluderTerrain('factory')).toBe(true);
    expect(isTallOccluderTerrain('pipe_seam')).toBe(true);
    expect(isTallOccluderTerrain('road')).toBe(false);
    const peek = computePeekBuildingCoords(stateWithLoaded);
    expect(peek.has('0,1')).toBe(true); // SW of (1,0)
    expect(peek.has('1,1')).toBe(true); // SE of (1,0)
    expect(peek.has('2,2')).toBe(true); // SW of (2,1)
    expect(peek.has('1,3')).toBe(false); // loaded cargo ignored
  });

  it('picks elevated isTallTarget Boss 3D meshes in aiming mode when ground behind is invalid', () => {
    const bossMesh = new THREE.Mesh(
      new THREE.BoxGeometry(1.6, 0.7, 0.8),
      new THREE.MeshBasicMaterial()
    );
    bossMesh.position.set(0, 0.45, 0);
    bossMesh.updateMatrixWorld(true);

    const ray = new THREE.Ray(new THREE.Vector3(0, 1.5, 2), new THREE.Vector3(0, -0.5, -1).normalize());
    const picked = pickPaperGrid(ray, {
      cols: 12,
      rows: 8,
      modeHint: 'aiming',
      validTargetKeys: new Set(['5,4']),
      unitTargets3D: [
        {
          coord: { x: 5, y: 4 },
          object: bossMesh,
          isAirborne: false,
          isTallTarget: true,
          worldCenter: new THREE.Vector3(0, 0.45, 0),
          boundingRadius: 1.05
        }
      ]
    });
    expect(picked).toEqual({ x: 5, y: 4 });
  });
});
