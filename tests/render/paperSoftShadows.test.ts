import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  CardstockMaterialLibrary,
  type CardstockDisposableBucket
} from '../../src/render/CardstockMaterial';
import { enablePaperSoftShadows } from '../../src/render/PaperSoftShadows';
import { PAPER_PALETTE } from '../../src/render/palette';

function makeBucket(): CardstockDisposableBucket {
  return { geometries: [], materials: [], textures: [] };
}

function expandIncludes(glsl: string): string {
  return glsl.replace(/#include\s+<([^>]+)>/g, (_m, name: string) => {
    const chunk = (THREE.ShaderChunk as Record<string, string | undefined>)[name];
    return chunk ?? `/* missing:${name} */`;
  });
}

describe('PaperSoftShadows (Three 0.172.0 BasicShadowMap PCSS)', () => {
  it('patches Three 0.172.0 shadowmap_pars_fragment and lights_fragment_begin idempotently with RGBA depth unpacking', () => {
    expect(enablePaperSoftShadows()).toBe(true);
    const afterFirstShadow = THREE.ShaderChunk.shadowmap_pars_fragment;
    const afterFirstLights = THREE.ShaderChunk.lights_fragment_begin;

    // Second invocation must be a strict idempotent no-op
    expect(enablePaperSoftShadows()).toBe(true);
    expect(THREE.ShaderChunk.shadowmap_pars_fragment).toBe(afterFirstShadow);
    expect(THREE.ShaderChunk.lights_fragment_begin).toBe(afterFirstLights);

    // Three 0.172.0 packs shadow depth into RGBA rather than single-channel .r
    expect(afterFirstShadow).toContain('#define PAPERCRAFT_PCSS');
    expect(afterFirstShadow).toContain('papercraftPCSS( shadowMap, shadowCoord.xy, shadowCoord.z )');
    expect(afterFirstShadow).toContain('unpackRGBAToDepth( texture2D( sm,');
    expect(afterFirstShadow).toContain('float orLitT = 1.0;');
    expect(afterFirstShadow).not.toContain('textureLod( sm,');
    expect(afterFirstShadow.match(/float papercraftPCSS/g)).toHaveLength(1);

    // BasicShadowMap #else branch inside getShadow() must route to papercraftPCSS
    const getShadowBody = afterFirstShadow.slice(
      afterFirstShadow.indexOf('float getShadow('),
      afterFirstShadow.indexOf('vec2 cubeToUV(')
    );
    expect(getShadowBody).toContain('shadow = papercraftPCSS( shadowMap, shadowCoord.xy, shadowCoord.z );');
    expect(getShadowBody).not.toContain('shadow = texture2DCompare( shadowMap, shadowCoord.xy, shadowCoord.z );');

    // lights_fragment_begin must support both LAMBERT_PAPER and standard MeshStandardMaterial
    expect(afterFirstLights).toContain('#ifdef LAMBERT_PAPER');
    expect(afterFirstLights).toContain('gPaperShadow =');
    expect(afterFirstLights).toContain('gPaperShadowT = ( directLight.visible && receiveShadow ) ? orLitT : 1.0;');
    expect(afterFirstLights).toContain('#else\n\t\t\tdirectLight.color *= ( directLight.visible && receiveShadow ) ? getShadow(');
  });

  it('produces consistent expanded GLSL and uniforms when combined with CardstockMaterialLibrary.paper', () => {
    expect(enablePaperSoftShadows()).toBe(true);
    const bucket = makeBucket();
    const lib = new CardstockMaterialLibrary(bucket);
    const mat = lib.paper(PAPER_PALETTE.cream, { translucency: 0.35 });

    const shader: THREE.WebGLProgramParametersWithUniforms = {
      uniforms: {},
      vertexShader: THREE.ShaderLib.lambert.vertexShader,
      fragmentShader: THREE.ShaderLib.lambert.fragmentShader
    } as unknown as THREE.WebGLProgramParametersWithUniforms;

    mat.onBeforeCompile(shader, {} as THREE.WebGLRenderer);

    const expandedVert = expandIncludes(shader.vertexShader);
    const expandedFrag = expandIncludes(shader.fragmentShader);

    expect(expandedVert).not.toContain('/* missing:');
    expect(expandedFrag).not.toContain('/* missing:');
    expect(expandedVert).toContain('vCardWorldPos');
    expect(expandedVert).toContain('vCardWorldNormal');

    expect(expandedFrag).toContain('#define LAMBERT_PAPER');
    expect(expandedFrag).toContain('papercraftPCSS');
    expect(expandedFrag).toContain('gPaperShadow');
    expect(expandedFrag).toContain('gPaperShadowT');
    expect(expandedFrag).toContain('RE_Direct_Lambert');
    expect(expandedFrag).toContain('uCardTransScale');
    expect(expandedFrag).toContain('uCardKeyDir');
    expect(expandedFrag).not.toContain('cardRimTerm');

    for (const uniformName of [
      'uCardGrainTex',
      'uCardNormalTex',
      'uCardCameraPos',
      'uCardCoreColor',
      'uCardKeyDir',
      'uCardEdgeStrength',
      'uCardGrainScale',
      'uCardTransScale',
      'uPaperWrap',
      'uPaperLeak',
      'uPaperTrans',
      'uPaperTransTint'
    ]) {
      expect(shader.uniforms[uniformName]).toBeDefined();
      expect(expandedFrag).toContain(`uniform `);
      expect(expandedFrag).toContain(uniformName);
    }
  });
});
