import * as THREE from 'three';

export interface PaperSoftShadowOptions {
  readonly softness?: number;
  readonly maxPenumbra?: number;
  readonly minPenumbra?: number;
  readonly sheet?: number;
  readonly blockerSamples?: number;
  readonly filterSamples?: number;
  readonly shadowWidth?: number;
  readonly shadowRange?: number;
}

const DEFAULT_OPTIONS: Required<PaperSoftShadowOptions> = {
  softness: 0.24,
  maxPenumbra: 0.44,
  minPenumbra: 0.012,
  sheet: 0.24,
  blockerSamples: 4,
  filterSamples: 6,
  shadowWidth: 20,
  shadowRange: 28
};

/**
 * 将 Three.js 0.172.0 的 BasicShadowMap 路径升级为面向立体书纸艺的 PCSS 接触硬化软影：
 * - 基于 RGBA 打包深度（unpackRGBAToDepth( texture2D( sm, uv ) )）执行 Vogel-disc 遮挡搜索与接触硬化过滤；
 * - 同步计算透光厚度比例 orLitT，并在 lights_fragment_begin 中按 #ifdef LAMBERT_PAPER 写入 gPaperShadow / gPaperShadowT；
 * - 幂等设计：重复调用或无 ShaderChunk 环境均安全无副作用。
 */
export function enablePaperSoftShadows(opts: PaperSoftShadowOptions = {}): boolean {
  const shadowChunk = THREE.ShaderChunk?.shadowmap_pars_fragment;
  const lightsChunk = THREE.ShaderChunk?.lights_fragment_begin;
  if (typeof shadowChunk !== 'string' || typeof lightsChunk !== 'string') {
    return false;
  }

  let shadowPatched = shadowChunk.includes('papercraftPCSS');
  if (!shadowPatched) {
    const cfg = { ...DEFAULT_OPTIONS, ...opts };
    const safeWidth = Math.max(1, cfg.shadowWidth);
    const safeRange = Math.max(1, cfg.shadowRange);
    const blockerSamples = Math.max(4, Math.round(cfg.blockerSamples));
    const filterSamples = Math.max(6, Math.round(cfg.filterSamples));
    const f = (v: number): string => v.toFixed(6);
    const vogelOffset = (i: number, n: number, phaseOffset: number): string => {
      const r = Math.sqrt((i + 0.5) / n);
      const t = i * 2.39996323 + phaseOffset;
      return `vec2( ${f(r * Math.cos(t))}, ${f(r * Math.sin(t))} )`;
    };
    const blockerTapGlsl = Array.from({ length: blockerSamples }, (_, i) => {
      const ofs = vogelOffset(i, blockerSamples, 0);
      return `  { float d = unpackRGBAToDepth( texture2D( sm, uv + ( rot * ${ofs} ) * OR_SEARCH_UV ) ); if ( d < zr ) { blk += d; n += 1.0; maxBlk = max( maxBlk, d ); } }`;
    }).join('\n');
    const filterTapGlsl = Array.from({ length: filterSamples }, (_, i) => {
      const ofs = vogelOffset(i, filterSamples, 1.7);
      return `  { float d = unpackRGBAToDepth( texture2D( sm, uv + ( rot * ${ofs} ) * rad ) ); sum += step( zr, d ); st += step( zr - OR_THICK, d ); }`;
    }).join('\n');

    const pcssHeader = /* glsl */ `
#define PAPERCRAFT_PCSS
#define OR_SEARCH_UV ${f(cfg.maxPenumbra / safeWidth)}
#define OR_PENUMBRA ${f((safeRange * cfg.softness) / safeWidth)}
#define OR_MIN_UV ${f(cfg.minPenumbra / safeWidth)}
#define OR_THICK ${f(cfg.sheet / safeRange)}
float orLitT = 1.0;
float orIGN( vec2 p ) { return fract( 52.9829189 * fract( dot( p, vec2( 0.06711056, 0.00583715 ) ) ) ); }
float papercraftPCSS( sampler2D sm, vec2 uv, float zr ) {
  float phi = orIGN( gl_FragCoord.xy ) * 6.2831853;
  float c = cos( phi );
  float s = sin( phi );
  mat2 rot = mat2( c, -s, s, c );
  float blk = 0.0;
  float n = 0.0;
  float maxBlk = 0.0;
${blockerTapGlsl}
  if ( n < 0.5 ) { orLitT = 1.0; return 1.0; }
  if ( n > ${(blockerSamples - 0.5).toFixed(1)} && ( zr - maxBlk ) > OR_THICK ) { orLitT = 0.0; return 0.0; }
  blk /= n;
  float rad = clamp( ( zr - blk ) * OR_PENUMBRA, OR_MIN_UV, OR_SEARCH_UV );
  float sum = 0.0;
  float st = 0.0;
${filterTapGlsl}
  orLitT = st / ${filterSamples.toFixed(1)};
  return sum / ${filterSamples.toFixed(1)};
}
`;

    const useShadowMarker = '#ifdef USE_SHADOWMAP';
    const getShadowFnIdx = shadowChunk.indexOf('float getShadow(');
    const shadowInitAnchor = 'float shadow = 1.0;';
    const basicElseAnchor = '#else\n\t\t\tshadow = texture2DCompare( shadowMap, shadowCoord.xy, shadowCoord.z );\n\t\t#endif';
    const returnAnchor = 'return mix( 1.0, shadow, shadowIntensity );';

    const initIdx = getShadowFnIdx >= 0 ? shadowChunk.indexOf(shadowInitAnchor, getShadowFnIdx) : -1;
    const elseIdx = initIdx >= 0 ? shadowChunk.indexOf(basicElseAnchor, initIdx) : -1;
    const retIdx = elseIdx >= 0 ? shadowChunk.indexOf(returnAnchor, elseIdx) : -1;

    if (!shadowChunk.includes(useShadowMarker) || initIdx < 0 || elseIdx < 0 || retIdx < 0) {
      return false;
    }

    const withResetAndReturn =
      shadowChunk.slice(0, initIdx + shadowInitAnchor.length) +
      '\n\t\torLitT = 1.0;' +
      shadowChunk.slice(initIdx + shadowInitAnchor.length, elseIdx) +
      '#else\n\t\t\tshadow = papercraftPCSS( shadowMap, shadowCoord.xy, shadowCoord.z );\n\t\t#endif' +
      shadowChunk.slice(elseIdx + basicElseAnchor.length, retIdx) +
      'orLitT = mix( 1.0, orLitT, shadowIntensity );\n\t\t' +
      shadowChunk.slice(retIdx);

    THREE.ShaderChunk.shadowmap_pars_fragment = withResetAndReturn.replace(
      useShadowMarker,
      `${useShadowMarker}\n${pcssHeader}`
    );
    shadowPatched = true;
  }

  let lightsPatched = lightsChunk.includes('gPaperShadow');
  if (!lightsPatched) {
    const dirInfoKey = 'getDirectionalLightInfo( directionalLight, directLight );';
    const dirShadowKey =
      'directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ]';
    const infoIdx = lightsChunk.indexOf(dirInfoKey);
    const shadowIdx = infoIdx >= 0 ? lightsChunk.indexOf(dirShadowKey, infoIdx) : -1;
    const shadowEnd = shadowIdx >= 0 ? lightsChunk.indexOf(';', shadowIdx) + 1 : -1;

    if (infoIdx < 0 || shadowIdx < 0 || shadowEnd <= shadowIdx) {
      return false;
    }

    const originalCall = lightsChunk.slice(shadowIdx + 'directLight.color *= '.length, shadowEnd);
    const wrappedDirShadow = [
      '#ifdef LAMBERT_PAPER',
      `\t\t\tgPaperShadow = ${originalCall}`,
      '\t\t\t#ifdef PAPERCRAFT_PCSS',
      '\t\t\t\tgPaperShadowT = ( directLight.visible && receiveShadow ) ? orLitT : 1.0;',
      '\t\t\t#else',
      '\t\t\t\tgPaperShadowT = gPaperShadow;',
      '\t\t\t#endif',
      '\t\t#else',
      `\t\t\tdirectLight.color *= ${originalCall}`,
      '\t\t#endif'
    ].join('\n');

    const withShadowHook =
      lightsChunk.slice(0, shadowIdx) + wrappedDirShadow + lightsChunk.slice(shadowEnd);

    const resetHook = `${dirInfoKey}\n\t\t#ifdef LAMBERT_PAPER\n\t\tgPaperShadow = 1.0;\n\t\tgPaperShadowT = 1.0;\n\t\t#endif`;
    THREE.ShaderChunk.lights_fragment_begin = withShadowHook.replace(dirInfoKey, resetHook);
    lightsPatched = true;
  }

  return shadowPatched && lightsPatched;
}
