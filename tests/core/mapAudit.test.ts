import { describe, expect, it } from 'vitest';
import { BUILTIN_MAPS, CAMPAIGN_MAPS, SKIRMISH_MAPS } from '../../src/data/maps';
import { auditMap, parseAsciiTerrain, type MapSpec } from '../../tools/map-audit/auditMap';

const TWIN_CROSSINGS_ROWS = [
  '^ T . . @ . ~ . . . T T ^ ^',
  '. H F = = = # = = . @ . T .',
  '. C . = . T ~ . . . % % . @',
  '. . ^ = . . ~ T . . . . T .',
  'R . & = T . ~ ~ . T = & . R',
  'R . & = T . ~ ~ . T = & . R',
  '. T . . . . T ~ . . = ^ . .',
  '@ . % % . . . ~ T . = . c .',
  '. T . @ . = = # = = = f h .',
  '^ ^ T T . . . ~ . @ . . T ^'
] as const;

function makeTwinCrossings(p0Funds = 0, p1Funds = 1000): MapSpec {
  return {
    id: 'twin_crossings',
    name: '双子渡口',
    mode: 'skirmish',
    size: [14, 10],
    rows: TWIN_CROSSINGS_ROWS,
    players: [
      { faction: 'crimson', cos: ['blaze', 'dolly'], funds: p0Funds },
      { faction: 'azure', cos: ['noah', 'celine'], funds: p1Funds }
    ],
    units: []
  };
}

describe('parseAsciiTerrain', () => {
  it('parses the 14x10 twin_crossings grid dimensions and ownership markers', () => {
    const grid = parseAsciiTerrain([14, 10], TWIN_CROSSINGS_ROWS);
    expect(grid).toHaveLength(10);
    expect(grid[0]).toHaveLength(14);
    expect(grid[1]?.[1]).toMatchObject({ terrain: 'hq', owner: 0 });
    expect(grid[1]?.[2]).toMatchObject({ terrain: 'factory', owner: 0 });
    expect(grid[1]?.[6]).toMatchObject({ terrain: 'road', owner: null, isBridge: true });
    expect(grid[8]?.[11]).toMatchObject({ terrain: 'factory', owner: 1 });
    expect(grid[8]?.[12]).toMatchObject({ terrain: 'hq', owner: 1 });
  });
});

describe('auditMap Pointy-Top Hex tactical & level-design rules', () => {
  it('passes 14x10 even-height twin_crossings with FTA compensation and 3+ routes', () => {
    const report = auditMap(makeTwinCrossings(0, 1000));
    expect(report.issues).toEqual([]);
    expect(report.summary.passed).toBe(true);
    expect(report.summary.errors).toBe(0);
    expect(report.summary.warnings).toBe(0);
    expect(report.metrics.minFactoryTreadDist).toBeGreaterThanOrEqual(12);
    expect(report.metrics.hoverOrExoFlankExists).toBe(true);
    expect(report.metrics.maxContiguousHighTerrain).toBeLessThanOrEqual(3);
  });

  it('flags EVEN_HEIGHT_HEX_SYMMETRY error when height is odd or layout is asymmetric', () => {
    const oddReport = auditMap({
      id: 'odd_hex',
      name: 'Odd Height',
      mode: 'skirmish',
      size: [6, 3],
      rows: ['H F . . . .', '. . . . . .', '. . . . f h'],
      players: [
        { faction: 'crimson', cos: ['blaze'], funds: 0 },
        { faction: 'azure', cos: ['noah'], funds: 1000 }
      ]
    });
    expect(
      oddReport.issues.some((i) => i.severity === 'ERROR' && i.code === 'EVEN_HEIGHT_HEX_SYMMETRY')
    ).toBe(true);

    const asymReport = auditMap({
      id: 'asym_hex',
      name: 'Asym Hex',
      mode: 'skirmish',
      size: [6, 2],
      rows: ['H F ^ . . .', '. . . . f h'],
      players: [
        { faction: 'crimson', cos: ['blaze'], funds: 0 },
        { faction: 'azure', cos: ['noah'], funds: 1000 }
      ]
    });
    expect(
      asymReport.issues.some((i) => i.severity === 'ERROR' && i.code === 'EVEN_HEIGHT_HEX_SYMMETRY')
    ).toBe(true);
  });

  it('flags an ERROR when a neutral factory sits at map center', () => {
    const rows = [
      'H F . . . . ~ . . . . . . .',
      '. . . . . . & . . . . . . .',
      '. . . . . . & . . . . . . .',
      '. . . . . . ~ . . . . . f h'
    ];
    const report = auditMap({
      id: 'bad_center_factory',
      name: 'Central Factory Trap',
      mode: 'skirmish',
      size: [14, 4],
      rows,
      players: [
        { faction: 'crimson', cos: ['blaze'], funds: 0 },
        { faction: 'azure', cos: ['noah'], funds: 1000 }
      ]
    });
    expect(report.issues.some((i) => i.severity === 'ERROR' && i.code === 'CENTER_NEUTRAL_FACTORY')).toBe(
      true
    );
    expect(report.summary.passed).toBe(false);
  });

  it('flags an ERROR when opposing factories are closer than 12 TREAD steps', () => {
    const rows = [
      'H F = = = = = . .',
      '. . = = = = = f h'
    ];
    const report = auditMap({
      id: 'bad_rush',
      name: 'Rush Map',
      mode: 'skirmish',
      size: [9, 2],
      rows,
      players: [
        { faction: 'crimson', cos: ['blaze'], funds: 0 },
        { faction: 'azure', cos: ['noah'], funds: 1000 }
      ]
    });
    expect(report.issues.some((i) => i.severity === 'ERROR' && i.code === 'FACTORY_RUSH_DISTANCE')).toBe(
      true
    );
    expect(report.summary.passed).toBe(false);
  });

  it('flags a WARN when symmetric PvP map gives Player 2 zero FTA compensation', () => {
    const report = auditMap(makeTwinCrossings(0, 0));
    expect(report.issues.some((i) => i.severity === 'WARN' && i.code === 'FTA_UNCOMPENSATED')).toBe(
      true
    );
  });

  it('flags a WARN for >=4 contiguous high terrain tiles along any of the 3 hex axes', () => {
    const rows = [
      'H F . ^ . . . . . . . . . .',
      '. . . ^ . . . . . . . . . .',
      '. . . . ^ . . . . . . . . .',
      '. . . . ^ . . . . . . . . .',
      '. . . . . = = = = = = = f h'
    ];
    const report = auditMap({
      id: 'bad_occlusion_hex_axis',
      name: 'Mountain Wall',
      mode: 'campaign',
      size: [14, 5],
      rows,
      players: [
        { faction: 'crimson', cos: ['blaze'], funds: 0 },
        { faction: 'azure', cos: ['noah'], funds: 1000 }
      ]
    });
    expect(report.issues.some((i) => i.severity === 'WARN' && i.code === 'OCCLUSION_WALL')).toBe(true);
  });

  it('flags a WARN for a single drawbridge chokepoint with no HOVER/EXO/pipe_seam flank', () => {
    const rows = [
      'H F . . . . W . . . . . . .',
      '. . . . . . W . . . . . . .',
      '. = = = = = D = = = = = = .',
      '. . . . . . W . . . . . . .',
      '. . . . . . W . . . . . f h'
    ];
    const report = auditMap({
      id: 'bad_choke',
      name: 'One Bridge Stalemate',
      mode: 'campaign',
      size: [14, 5],
      rows,
      players: [
        { faction: 'crimson', cos: ['blaze'], funds: 0 },
        { faction: 'azure', cos: ['noah'], funds: 1000 }
      ]
    });
    // Verify campaign bypasses symmetry but run explicit skirmish choke check below
    expect(report.summary.errors).toBe(0);

    const skirmishChoke = auditMap({
      id: 'bad_choke_skirmish',
      name: 'Symmetric Choke',
      mode: 'skirmish',
      size: [10, 4],
      rows: [
        'H F = D W . . . . .',
        'W W W . W . . . W W',
        'W W . . . W . W W W',
        '. . . . . W D = f h'
      ],
      players: [
        { faction: 'crimson', cos: ['blaze'], funds: 0 },
        { faction: 'azure', cos: ['noah'], funds: 1000 }
      ]
    });
    expect(
      skirmishChoke.issues.some((i) => i.severity === 'WARN' && i.code === 'CHOKEPOINT_NO_FLANK')
    ).toBe(true);
  });

  it('audits all BUILTIN_MAPS including skirmish and prologue campaign maps with zero issues', () => {
    expect(SKIRMISH_MAPS.map((m) => m.id)).toEqual([
      'twin_crossings',
      'rivet_outpost',
      'skyline_airfield',
      'brass_conduit',
      'amber_canal',
      'emerald_canopy',
      'foundry_ring',
      'iron_causeway',
      'mist_switchyard',
      'soot_refinery',
      'wind_plateau',
      'cobalt_deltas',
      'acid_basin',
      'paper_citadel',
      'clockwork_pass',
      'thunder_mesa'
    ]);
    expect(CAMPAIGN_MAPS.map((m) => m.id)).toEqual([
      'prologue_0_1',
      'prologue_0_2',
      'prologue_0_3',
      'campaign_1_1',
      'campaign_1_2',
      'campaign_1_3',
      'campaign_1_4',
      'campaign_2_1',
      'campaign_2_2',
      'campaign_2_3',
      'campaign_2_4'
    ]);
    for (const spec of BUILTIN_MAPS) {
      const report = auditMap(spec);
      expect(report.issues).toEqual([]);
      expect(report.summary.passed).toBe(true);
    }
  });
});
