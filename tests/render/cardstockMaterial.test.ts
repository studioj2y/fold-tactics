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
    const clonedPaper = colorPass[0]!.material as THREE.MeshLambertMaterial;
    expect(clonedPaper).toBeInstanceOf(THREE.MeshLambertMaterial);
    expect(clonedPaper.opacity).toBeCloseTo(0.52, 4);
    expect(clonedPaper.onBeforeCompile).toBe(mat1.onBeforeCompile);
    expect(clonedPaper.customProgramCacheKey).toBe(mat1.customProgramCacheKey);
  });

  it('uses dead-matte MeshLambertMaterial LAMBERT_PAPER BRDF without Fresnel rim, supports map/translucency/jitter/mood, and injects fog shader cleanly', () => {
    const bucket = makeBucket();
    const lib = new CardstockMaterialLibrary(bucket);

    const fogMat = lib.paper(PAPER_PALETTE.sageBase);
    expect(fogMat).toBeInstanceOf(THREE.MeshLambertMaterial);
    expect(lib.metalWire()).toBeInstanceOf(THREE.MeshStandardMaterial);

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

    const makeMockLambertShader = (): THREE.WebGLProgramParametersWithUniforms =>
      ({
        uniforms: {},
        vertexShader: THREE.ShaderLib.lambert.vertexShader,
        fragmentShader: THREE.ShaderLib.lambert.fragmentShader
      }) as unknown as THREE.WebGLProgramParametersWithUniforms;

    const mockPulseShader = makeMockLambertShader();
    pulseMat.onBeforeCompile(mockPulseShader, {} as THREE.WebGLRenderer);
    expect(mockPulseShader.uniforms.uCardReadyPulse?.value).toBeCloseTo(0.75, 4);
    expect(mockPulseShader.fragmentShader).toContain('uCardReadyPulse');
    expect(mockPulseShader.fragmentShader).toContain('#define LAMBERT_PAPER');
    expect(mockPulseShader.fragmentShader).toContain('RE_Direct_Lambert');
    expect(mockPulseShader.fragmentShader).toContain('uPaperWrap');
    expect(mockPulseShader.fragmentShader).toContain('uPaperLeak');
    expect(mockPulseShader.fragmentShader).toContain('uPaperShadowTint');
    expect(mockPulseShader.fragmentShader).toContain('uPaperHighlightTint');
    expect(mockPulseShader.fragmentShader).toContain('uPaperHueShift');
    expect(mockPulseShader.fragmentShader).toContain('uCardKeyDir');
    expect(mockPulseShader.fragmentShader).not.toContain('cardRimTerm');
    expect(mockPulseShader.fragmentShader).not.toContain('uCardRimStrength');
    expect(mockPulseShader.fragmentShader).not.toContain('roughnessFactor');
    expect(mockPulseShader.uniforms.uPaperWrap?.value).toBeCloseTo(0.28, 4);
    expect(mockPulseShader.uniforms.uPaperHueShift?.value).toBeCloseTo(0.24, 4);
    expect((mockPulseShader.uniforms.uPaperLeak?.value as THREE.Color).getHexString()).toBe('cf9e6e');
    expect((mockPulseShader.uniforms.uPaperTransTint?.value as THREE.Color).getHexString()).toBe('ffd49e');
    expect((mockPulseShader.uniforms.uPaperShadowTint?.value as THREE.Color).getHexString()).toBe('e4eff5');
    expect((mockPulseShader.uniforms.uPaperHighlightTint?.value as THREE.Color).getHexString()).toBe('fff4dc');

    // Optional map, translucency, flatShading, toneJitter, key direction & weather mood
    const printData = new Uint8Array([220, 200, 180, 255, 190, 170, 150, 255, 200, 180, 160, 255, 210, 190, 170, 255]);
    const printTex = new THREE.DataTexture(printData, 2, 2, THREE.RGBAFormat);
    printTex.needsUpdate = true;
    const canopyMat = lib.paper(PAPER_PALETTE.sageBase, {
      map: printTex,
      translucency: 0.32,
      toneJitter: 0.045,
      flat: true
    });
    expect(canopyMat.map).toBe(printTex);
    expect(canopyMat.flatShading).toBe(true);
    expect(canopyMat.color.getHex()).not.toBe(new THREE.Color(PAPER_PALETTE.sageBase).getHex());
    expect(canopyMat.customProgramCacheKey!()).toBe('ironstack-cardstock-v5-fog-map');
    const mockCanopyShader = makeMockLambertShader();
    canopyMat.onBeforeCompile(mockCanopyShader, {} as THREE.WebGLRenderer);
    expect(mockCanopyShader.uniforms.uCardTransScale?.value).toBeCloseTo(0.32, 4);

    lib.updateKeyDirection(new THREE.Vector3(-10.5, 11.2, 6.2));
    const keyDir = mockCanopyShader.uniforms.uCardKeyDir?.value as THREE.Vector3;
    expect(keyDir.length()).toBeCloseTo(1.0, 4);
    expect(keyDir.x).toBeLessThan(0);
    expect(keyDir.z).toBeGreaterThan(0);

    lib.updateWeatherMood('thunderstorm', 1);
    expect(mockCanopyShader.uniforms.uPaperWrap?.value).toBeGreaterThan(0.28);
    expect(mockCanopyShader.uniforms.uPaperHueShift?.value).toBeGreaterThan(0.24);
    expect((mockCanopyShader.uniforms.uPaperLeak?.value as THREE.Color).getHexString()).not.toBe('cf9e6e');
    expect((mockCanopyShader.uniforms.uPaperShadowTint?.value as THREE.Color).getHexString()).toBe('cbdcf2');
    lib.updateWeatherMood('clear', 1);
    expect(mockCanopyShader.uniforms.uPaperWrap?.value).toBeCloseTo(0.28, 4);
    expect(mockCanopyShader.uniforms.uPaperHueShift?.value).toBeCloseTo(0.24, 4);

    lib.updateFogMask(4, 3, [{ x: 2, y: 1 }]);

    const mockFogShader = makeMockLambertShader();
    fogMat.onBeforeCompile(mockFogShader, {} as THREE.WebGLRenderer);

    expect(mockFogShader.uniforms.uFogActive?.value).toBe(1);
    expect(mockFogShader.vertexShader).toContain('#ifdef USE_INSTANCING');
    expect(mockFogShader.vertexShader).toContain('instanceMatrix');
    expect(mockFogShader.fragmentShader).toContain('uFogMaskTex');
    expect(mockFogShader.fragmentShader).toContain('hatchLine1');

    const mockImmShader = makeMockLambertShader();
    immMat.onBeforeCompile(mockImmShader, {} as THREE.WebGLRenderer);

    expect(mockImmShader.uniforms.uFogMaskTex).toBeUndefined();
    expect(mockImmShader.fragmentShader).not.toContain('uFogMaskTex');

    lib.updateFogMask(4, 3, []);
    expect(mockFogShader.uniforms.uFogActive?.value).toBe(0);
  });

  it('lazily wires PaperPrintAtlas motifs, quantizes toneJitter cache buckets, and disposes cleanly', () => {
    const bucket = makeBucket();
    const lib = new CardstockMaterialLibrary(bucket);

    const roofTexA = lib.printTexture('roof_shingles');
    const roofTexB = lib.printTexture('roof_shingles');
    expect(roofTexA).toBeInstanceOf(THREE.DataTexture);
    expect(roofTexA).toBe(roofTexB);
    expect(bucket.textures).toContain(roofTexA);

    const armorA = lib.paper(PAPER_PALETTE.factions.crimson[1], {
      motif: 'armor_plate',
      repeatX: 2,
      repeatY: 2,
      toneJitter: 0.041,
      edgeStrength: 0.18
    });
    const armorB = lib.paper(PAPER_PALETTE.factions.crimson[1], {
      motif: 'armor_plate',
      repeatX: 2,
      repeatY: 2,
      toneJitter: 0.043,
      edgeStrength: 0.18
    });
    const armorNeg = lib.paper(PAPER_PALETTE.factions.crimson[1], {
      motif: 'armor_plate',
      repeatX: 2,
      repeatY: 2,
      toneJitter: -0.041,
      edgeStrength: 0.18
    });

    expect(armorA.map).toBeInstanceOf(THREE.DataTexture);
    expect(armorA.map?.repeat.x).toBe(2);
    expect(armorA).toBe(armorB);
    expect(armorA).not.toBe(armorNeg);

    lib.dispose();
    const roofAfterDispose = lib.printTexture('roof_shingles');
    expect(roofAfterDispose).not.toBe(roofTexA);
    lib.dispose();
  });
});
