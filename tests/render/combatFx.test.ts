import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  PaperFxPool,
  computeAttackStartDelaySec,
  computeMoveHopDurationSec,
  resolveWeaponFxProfile
} from '../../src/render/PaperFxPool';
import {
  createPaperAirburstMaterial,
  createPaperBeamMaterial,
  createPaperPowerPillarMaterial,
  createPaperShockwaveMaterial
} from '../../src/render/PaperVfxShaders';

describe('PaperFxPool combat impact visuals', () => {
  it('spawns tracer, burst, ring, hit sparks and defender hit-jolt then cleans up cleanly', () => {
    const pool = new PaperFxPool();

    pool.triggerAttack('atk-1', { x: 2, y: 3 }, { x: 3, y: 3 }, 10, 8, 0.2, {
      defenderUnitId: 'def-1',
      targetSurfaceY: 0.2,
      damage: 55
    });

    // 3 puffs + 1 tracer + 1 ring + 2 starbursts + 6 hit sparks = 13 transient meshes
    expect(pool.group.children.length).toBe(13);

    // At t = 0.03s: attacker has negative recoil; defender waits for impactDelay (0.075s)
    pool.update(0.03);
    const atkEarly = pool.sampleUnitTransform('atk-1', 10, 8);
    expect(atkEarly).not.toBeNull();
    expect(atkEarly!.recoilX).toBeLessThan(0);
    expect(pool.sampleUnitTransform('def-1', 10, 8)).toBeNull();

    // Advance past impact delay (total 0.12s): defender kicks forward & tilts
    pool.update(0.09);
    const defHit = pool.sampleUnitTransform('def-1', 10, 8);
    expect(defHit).not.toBeNull();
    expect(defHit!.recoilX).toBeGreaterThan(0);
    expect(defHit!.yLift).toBeGreaterThan(0);
    expect(Math.abs(defHit!.hitTiltX) + Math.abs(defHit!.hitTiltZ)).toBeGreaterThan(0);

    // Advance well past all lifetimes -> auto-cleaned
    for (let i = 0; i < 12; i++) {
      pool.update(0.06);
      pool.sampleUnitTransform('atk-1', 10, 8);
      pool.sampleUnitTransform('def-1', 10, 8);
    }
    expect(pool.group.children.length).toBe(0);
    expect(pool.sampleUnitTransform('atk-1', 10, 8)).toBeNull();
    expect(pool.sampleUnitTransform('def-1', 10, 8)).toBeNull();

    pool.dispose();
  });

  it('delays counterattack recoil and impact cleanly when delaySec is set', () => {
    const pool = new PaperFxPool();
    pool.triggerAttack('def-1', { x: 4, y: 2 }, { x: 3, y: 2 }, 10, 8, 0.2, {
      defenderUnitId: 'atk-1',
      targetSurfaceY: 0.2,
      damage: 25,
      delaySec: 0.16
    });

    pool.update(0.08);
    expect(pool.sampleUnitTransform('def-1', 10, 8)).toBeNull();
    expect(pool.sampleUnitTransform('atk-1', 10, 8)).toBeNull();

    pool.update(0.12); // elapsed = 0.20s > 0.16s
    const counterRecoil = pool.sampleUnitTransform('def-1', 10, 8);
    expect(counterRecoil).not.toBeNull();
    expect(counterRecoil!.recoilX).toBeGreaterThan(0); // shooting left (-X) kicks +X

    pool.reset();
    expect(pool.group.children.length).toBe(0);
    pool.dispose();
  });

  it('waits for multi-hex move hop to finish before firing tracer, recoil, hit-jolt, and destroy confetti', () => {
    const pool = new PaperFxPool();
    const path = [
      { x: 0, y: 3 },
      { x: 1, y: 3 },
      { x: 2, y: 3 }
    ];
    const hopDuration = computeMoveHopDurationSec(path.length);
    const attackDelay = computeAttackStartDelaySec(path.length);
    expect(hopDuration).toBeCloseTo(0.20, 5);
    expect(attackDelay).toBeCloseTo(0.36, 5);

    pool.triggerMoveHop('atk-1', path);
    pool.triggerAttack('atk-1', { x: 2, y: 3 }, { x: 3, y: 3 }, 10, 8, 0.2, {
      defenderUnitId: 'def-1',
      targetSurfaceY: 0.2,
      damage: 70,
      delaySec: attackDelay
    });
    pool.triggerDestroyConfetti({ x: 3, y: 3 }, 'soot', 10, 8, 0.2, attackDelay + 0.075);

    // During walk (t = 0.08s < 0.20s): moving & rotating along hop path, all combat FX hidden
    pool.update(0.08);
    const midHop = pool.sampleUnitTransform('atk-1', 10, 8);
    expect(midHop).not.toBeNull();
    expect(midHop!.hasHop).toBe(true);
    expect(midHop!.hopYaw).not.toBeNull();
    expect(midHop!.recoilX).toBe(0);
    expect(pool.sampleUnitTransform('def-1', 10, 8)).toBeNull();
    expect(pool.group.children.every((child) => !child.visible)).toBe(true);

    // After arriving adjacent and firing (t = 0.38s > 0.36s, before impact at 0.435s)
    pool.update(0.30);
    const arrivedFire = pool.sampleUnitTransform('atk-1', 10, 8);
    expect(arrivedFire).not.toBeNull();
    expect(arrivedFire!.hasHop).toBe(false);
    expect(arrivedFire!.recoilX).toBeLessThan(0);
    expect(pool.group.children.some((child) => child.visible)).toBe(true);
    expect(pool.sampleUnitTransform('def-1', 10, 8)).toBeNull();

    // After tracer impact (t = 0.46s > 0.435s): defender jolts + impact/confetti become visible
    pool.update(0.08);
    const defHit = pool.sampleUnitTransform('def-1', 10, 8);
    expect(defHit).not.toBeNull();
    expect(defHit!.recoilX).toBeGreaterThan(0);

    for (let i = 0; i < 15; i++) {
      pool.update(0.06);
      pool.sampleUnitTransform('atk-1', 10, 8);
      pool.sampleUnitTransform('def-1', 10, 8);
    }
    expect(pool.group.children.length).toBe(0);
    pool.dispose();
  });

  it('resolves distinct weapon profiles and spawns curved arcs, aim guides, and scorch remnants cleanly', () => {
    expect(resolveWeaponFxProfile('INF', null, false)).toBe('mg_burst');
    expect(resolveWeaponFxProfile('LT', 9, false)).toBe('heavy_cannon');
    expect(resolveWeaponFxProfile('LT', 0, false)).toBe('mg_burst');
    expect(resolveWeaponFxProfile('HOW', 6, true)).toBe('artillery_arc');
    expect(resolveWeaponFxProfile('KAT', 6, true)).toBe('rocket_salvo');
    expect(resolveWeaponFxProfile('GUN', 6, false)).toBe('air_dive');
    expect(resolveWeaponFxProfile('HOV', 6, false)).toBe('hover_skirmish');

    const pool = new PaperFxPool();
    pool.triggerAttack('how-1', { x: 1, y: 2 }, { x: 4, y: 2 }, 10, 8, 0.2, {
      defenderUnitId: 'def-2',
      targetSurfaceY: 0.2,
      damage: 65,
      delaySec: 0.24,
      impactDelayOffsetSec: 0.28,
      weaponProfile: 'artillery_arc',
      aimLeadSec: 0.20
    });
    pool.triggerScorchRemnant({ x: 4, y: 2 }, 10, 8, 0.2, 0.52);

    expect(pool.group.children.length).toBeGreaterThan(15);
    expect(pool.group.children.every((c) => c.userData.skipGtao === true)).toBe(true);

    // Advance past all lifetimes (including 2.8s scorch decal)
    for (let i = 0; i < 80; i++) {
      pool.update(0.06);
      pool.sampleUnitTransform('how-1', 10, 8);
      pool.sampleUnitTransform('def-2', 10, 8);
    }
    expect(pool.group.children.length).toBe(0);
    pool.dispose();
  });

  it('builds zero-texture procedural papercraft shaders and runs CO Power 3D pillar bursts cleanly', () => {
    const shock = createPaperShockwaveMaterial();
    const burst = createPaperAirburstMaterial();
    const beam = createPaperBeamMaterial();
    const pillar = createPaperPowerPillarMaterial();
    for (const mat of [shock, burst, beam, pillar]) {
      expect(mat).toBeInstanceOf(THREE.ShaderMaterial);
      expect(mat.transparent).toBe(true);
      expect(mat.depthWrite).toBe(false);
      expect(mat.uniforms.uProgress).toBeDefined();
      expect(mat.uniforms.uOpacity).toBeDefined();
      expect(mat.fragmentShader).not.toContain('#000000');
      mat.dispose();
    }

    const pool = new PaperFxPool();
    pool.triggerCoPowerBurst({ x: 3, y: 2 }, 'crimson', 'tag', 10, 8, 0.2);
    expect(pool.hasActiveEffects()).toBe(true);
    expect(pool.group.children.length).toBeGreaterThanOrEqual(19);
    expect(pool.group.children.every((c) => c.userData.skipGtao === true)).toBe(true);

    const hasShaderMesh = pool.group.children.some(
      (c) => c instanceof THREE.Mesh && c.material instanceof THREE.ShaderMaterial
    );
    expect(hasShaderMesh).toBe(true);

    for (let i = 0; i < 35; i++) {
      pool.update(0.05);
    }
    expect(pool.group.children.length).toBe(0);
    expect(pool.hasActiveEffects()).toBe(false);
    pool.dispose();
  });
});
