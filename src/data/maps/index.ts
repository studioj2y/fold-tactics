import twinCrossingsJson from '../../../assets/maps/twin_crossings.json';
import rivetOutpostJson from '../../../assets/maps/rivet_outpost.json';
import skylineAirfieldJson from '../../../assets/maps/skyline_airfield.json';
import brassConduitJson from '../../../assets/maps/brass_conduit.json';
import amberCanalJson from '../../../assets/maps/amber_canal.json';
import emeraldCanopyJson from '../../../assets/maps/emerald_canopy.json';
import foundryRingJson from '../../../assets/maps/foundry_ring.json';
import ironCausewayJson from '../../../assets/maps/iron_causeway.json';
import mistSwitchyardJson from '../../../assets/maps/mist_switchyard.json';
import sootRefineryJson from '../../../assets/maps/soot_refinery.json';
import windPlateauJson from '../../../assets/maps/wind_plateau.json';
import cobaltDeltasJson from '../../../assets/maps/cobalt_deltas.json';
import acidBasinJson from '../../../assets/maps/acid_basin.json';
import paperCitadelJson from '../../../assets/maps/paper_citadel.json';
import clockworkPassJson from '../../../assets/maps/clockwork_pass.json';
import thunderMesaJson from '../../../assets/maps/thunder_mesa.json';
import prologue01Json from '../../../assets/maps/prologue_0_1.json';
import prologue02Json from '../../../assets/maps/prologue_0_2.json';
import prologue03Json from '../../../assets/maps/prologue_0_3.json';
import campaign11Json from '../../../assets/maps/campaign_1_1.json';
import campaign12Json from '../../../assets/maps/campaign_1_2.json';
import campaign13Json from '../../../assets/maps/campaign_1_3.json';
import campaign14Json from '../../../assets/maps/campaign_1_4.json';
import campaign21Json from '../../../assets/maps/campaign_2_1.json';
import campaign22Json from '../../../assets/maps/campaign_2_2.json';
import campaign23Json from '../../../assets/maps/campaign_2_3.json';
import campaign24Json from '../../../assets/maps/campaign_2_4.json';
import { PUZZLE_MAPS } from '../puzzles';
import type { MapSpec } from '../../core/types';

export const SKIRMISH_MAPS: readonly MapSpec[] = [
  twinCrossingsJson as unknown as MapSpec,
  rivetOutpostJson as unknown as MapSpec,
  skylineAirfieldJson as unknown as MapSpec,
  brassConduitJson as unknown as MapSpec,
  amberCanalJson as unknown as MapSpec,
  emeraldCanopyJson as unknown as MapSpec,
  foundryRingJson as unknown as MapSpec,
  ironCausewayJson as unknown as MapSpec,
  mistSwitchyardJson as unknown as MapSpec,
  sootRefineryJson as unknown as MapSpec,
  windPlateauJson as unknown as MapSpec,
  cobaltDeltasJson as unknown as MapSpec,
  acidBasinJson as unknown as MapSpec,
  paperCitadelJson as unknown as MapSpec,
  clockworkPassJson as unknown as MapSpec,
  thunderMesaJson as unknown as MapSpec
];

export const CAMPAIGN_MAPS: readonly MapSpec[] = [
  prologue01Json as unknown as MapSpec,
  prologue02Json as unknown as MapSpec,
  prologue03Json as unknown as MapSpec,
  campaign11Json as unknown as MapSpec,
  campaign12Json as unknown as MapSpec,
  campaign13Json as unknown as MapSpec,
  campaign14Json as unknown as MapSpec,
  campaign21Json as unknown as MapSpec,
  campaign22Json as unknown as MapSpec,
  campaign23Json as unknown as MapSpec,
  campaign24Json as unknown as MapSpec
];

export const BUILTIN_MAPS: readonly MapSpec[] = [
  ...SKIRMISH_MAPS,
  ...CAMPAIGN_MAPS
];

export function getBuiltinMap(id: string): MapSpec {
  const found =
    BUILTIN_MAPS.find((m) => m.id === id) ?? PUZZLE_MAPS.find((m) => m.id === id);
  if (!found) {
    throw new Error(`Unknown builtin map id: ${id}`);
  }
  return found;
}
