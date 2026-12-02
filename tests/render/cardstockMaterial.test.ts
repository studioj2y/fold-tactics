import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  CardstockMaterialLibrary,
  applyVertexCreviceAO,
  createCoarsePaperGrainTexture,
  createDualPassPeekClone,
  createWovenCardstockNormalTexture,
  type CardstockDisposableBucket
} from '../../src/render/CardstockMaterial';
import { PAPER_PALETTE } from '../../src/render/palette';

function makeBucket(): CardstockDisposableBucket {
  return { geometries: [], materials: [], textures: [] };
}

describe('CardstockMaterial', () => {
  it('generates deterministic zero-DOM coarse cotton grain DataTexture', () => {
    const b1 = makeBucket();
    const b2 = makeBucket();
    const t1 = createCoarsePaperGrainTexture(b1, 64);
    const t2 = createCoarsePaperGrainTexture(b2, 64);

    expect(t1).toBeInstanceOf(THREE.DataTexture);
    expect(t1.wrapS).toBe(THREE.RepeatWrapping);
    expect(t1.wrapT).toBe(THREE.RepeatWrapping);
    expect(Array.from(t1.image.data as Uint8Array)).toEqual(Array.from(t2.image.data as Uint8Array));
    expect(b1.textures).toContain(t1);
  });

  it('generates deterministic Sobel woven cardstock normal DataTexture for zero-DOM lighting', () => {
    const b1 = makeBucket();
    const b2 = makeBucket();
    const n1 = createWovenCardstockNormalTexture(b1, 64);
    const n2 = createWovenCardstockNormalTexture(b2, 64);

    expect(n1).toBeInstanceOf(THREE.DataTexture);
    expect(n1.wrapS).toBe(THREE.RepeatWrapping);
    expect(n1.wrapT).toBe(THREE.RepeatWrapping);
    const d1 = n1.image.data as Uint8Array;
    expect(Array.from(d1)).toEqual(Array.from(n2.image.data as Uint8Array));

    let minR = 255;
    let maxR = 0;
    let minB = 255;
    for (let i = 0; i < d1.length; i += 4) {
      minR = Math.min(minR, d1[i]!);
      maxR = Math.max(maxR, d1[i]!);
      minB = Math.min(minB, d1[i + 2]!);
    }
    expect(minR).toBeLessThan(122);
    expect(maxR).toBeGreaterThan(134);
    expect(minB).toBeGreaterThan(180);
    expect(b1.textures).toContain(n1);
  });

  it('bakes warm espresso #3A2A1E crevice AO vertex colors (never pure black) and caches shader materials', () => {
    const bucket = makeBucket();
    const lib = new CardstockMaterialLibrary(bucket);
    const matA = lib.paper(PAPER_PALETTE.cream);
    const matB = lib.paper(PAPER_PALETTE.cream);
    expect(matA).toBe(matB);
    expect(matA.vertexColors).toBe(true);
    expect(typeof matA.onBeforeCompile).toBe('function');

    const box = new THREE.BoxGeometry(1, 1, 1);
    box.translate(0, 0.5, 0);
    applyVertexCreviceAO(box, { bottomY: 0, topY: 1, minAo: 0.76 });
    const colorAttr = box.getAttribute('color');
    const posAttr = box.getAttribute('position');
    expect(colorAttr).toBeDefined();

    let minBottomR = 1;
    let minBottomB = 1;
    let maxTopR = 0;
    for (let i = 0; i < posAttr.count; i++) {
      const y = posAttr.getY(i);
      const r = colorAttr.getX(i);
      const b = colorAttr.getZ(i);
      if (y < 0.05) {
        minBottomR = Math.min(minBottomR, r);
        minBottomB = Math.min(minBottomB, b);
      } else if (y > 0.95) {
        maxTopR = Math.max(maxTopR, r);
      }
    }
    expect(minBottomR).toBeGreaterThanOrEqual(0.75);
    expect(minBottomR).toBeLessThan(maxTopR);
    expect(minBottomB).toBeLessThan(minBottomR);

    lib.updateCameraPos(new THREE.Vector3(0, 12, 10));
    const decal = lib.createContactAoDecal(0.32, 0.24, 0.85);
    expect(decal.userData.skipGtao).toBe(true);
    expect((decal.material as THREE.MeshBasicMaterial).polygonOffset).toBe(true);
  });

  it('creates an X-ray-free two-pass EqualDepth peek clone with castShadow disabled and preserves paper shader', () => {
    const bucket = makeBucket();
    const lib = new CardstockMaterialLibrary(bucket);
    const src = new THREE.Group();
    const mat1 = lib.paper(PAPER_PALETTE.factions.crimson[1]);
    const part1 = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.6, 0.4), mat1);
    const part2 = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.2), lib.paper(PAPER_PALETTE.kraft));
    const decal = lib.createContactAoDecal(0.3, 0.3, 0.85);
    part1.castShadow = true;
    part2.castShadow = true;
    src.add(part1, part2, decal);

    const peek = createDualPassPeekClone(src, bucket, 0.52);
    const meshes: THREE.Mesh[] = [];
    peek.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) meshes.push(obj as THREE.Mesh);
    });
    const depthPre = meshes.filter((m) => (m.material as THREE.Material).colorWrite === false);
    const colorPass = meshes.filter((m) => (m.material as THREE.Material).depthFunc === THREE.EqualDepth);
    // Only solid geometry receives depth pre-pass + EqualDepth color pass (contactDecal excluded from pre-pass)
    expect(depthPre).toHaveLength(2);
    expect(colorPass).toHaveLength(2);
    expect(meshes.every((m) => m.castShadow === false && m.userData.skipGtao === true)).toBe(true);
    const clonedStd = colorPass[0]!.material as THREE.MeshStandardMaterial;
    expect(clonedStd.opacity).toBeCloseTo(0.52, 4);
    expect(clonedStd.onBeforeCompile).toBe(mat1.onBeforeCompile);
    expect(clonedStd.customProgramCacheKey).toBe(mat1.customProgramCacheKey);
  });

  it('injects world-space crosshatch fog shader on terrain/board materials while excluding fogImmune unit/book materials', () => {
    const bucket = makeBucket();
    const lib = new CardstockMaterialLibrary(bucket);

    const fogMat = lib.paper(PAPER_PALETTE.sageBase);
    lib.setDefaultFogImmune(true);
    const immMat = lib.paper(PAPER_PALETTE.sageBase);
    lib.setDefaultFogImmune(false);

    expect(fogMat).not.toBe(immMat);
    expect(fogMat.customProgramCacheKey!()).toBe('ironstack-cardstock-v5-fog');
    expect(immMat.customProgramCacheKey!()).toBe('ironstack-cardstock-v5-imm');

    lib.setDefaultFogImmune(true);
    lib.setDefaultReadyPulse(true);
    const pulseMat = lib.paper(PAPER_PALETTE.sageBase);
    lib.setDefaultReadyPulse(false);
    lib.setDefaultFogImmune(false);
    expect(pulseMat.customProgramCacheKey!()).toBe('ironstack-cardstock-v5-imm-rdy');
    lib.updateReadyPulse(0.75);
    const mockPulseShader: THREE.WebGLProgramParametersWithUniforms = {
      uniforms: {},
      vertexShader: '#include <common>\n#include <project_vertex>',
      fragmentShader:
        '#include <common>\n#include <color_fragment>\n#include <roughnessmap_fragment>\n#include <normal_fragment_maps>\n#include <lights_fragment_end>'
    } as unknown as THREE.WebGLProgramParametersWithUniforms;
    pulseMat.onBeforeCompile(mockPulseShader, {} as THREE.WebGLRenderer);
    expect(mockPulseShader.uniforms.uCardReadyPulse?.value).toBeCloseTo(0.75, 4);
    expect(mockPulseShader.fragmentShader).toContain('uCardReadyPulse');

    lib.updateFogMask(4, 3, [{ x: 2, y: 1 }]);

    const mockFogShader: THREE.WebGLProgramParametersWithUniforms = {
      uniforms: {},
      vertexShader: '#include <common>\n#include <project_vertex>',
      fragmentShader:
        '#include <common>\n#include <color_fragment>\n#include <roughnessmap_fragment>\n#include <normal_fragment_maps>\n#include <lights_fragment_end>'
    } as unknown as THREE.WebGLProgramParametersWithUniforms;
    fogMat.onBeforeCompile(mockFogShader, {} as THREE.WebGLRenderer);

    expect(mockFogShader.uniforms.uFogActive?.value).toBe(1);
    expect(mockFogShader.fragmentShader).toContain('uFogMaskTex');
    expect(mockFogShader.fragmentShader).toContain('hatchLine1');

    const mockImmShader: THREE.WebGLProgramParametersWithUniforms = {
      uniforms: {},
      vertexShader: '#include <common>\n#include <project_vertex>',
      fragmentShader:
        '#include <common>\n#include <color_fragment>\n#include <roughnessmap_fragment>\n#include <normal_fragment_maps>\n#include <lights_fragment_end>'
    } as unknown as THREE.WebGLProgramParametersWithUniforms;
    immMat.onBeforeCompile(mockImmShader, {} as THREE.WebGLRenderer);

    expect(mockImmShader.uniforms.uFogMaskTex).toBeUndefined();
    expect(mockImmShader.fragmentShader).not.toContain('uFogMaskTex');

    lib.updateFogMask(4, 3, []);
    expect(mockFogShader.uniforms.uFogActive?.value).toBe(0);
  });
});
