import type { LocalizedPuzzleMeta } from '../types';

export const EN_US_PUZZLES: Readonly<Record<string, LocalizedPuzzleMeta>> = {
  puzzle_01: {
    name: 'Iron Harvest',
    mechanicTag: 'Focus Fire',
    objectiveSummary: 'Destroy the enemy Light Tank in 1 turn',
    hintText:
      'Have both Light Tanks gang up on the open plain—soften the target with the first strike, then finish it off.'
  },
  puzzle_02: {
    name: 'Break the Ring',
    mechanicTag: 'ZOC Breach',
    objectiveSummary: 'Smash the blocking tank and finish the wounded Infantry in 1 turn',
    hintText:
      'The enemy Light Tank’s ZOC seals the road. One-shot it with your Iron Walker first so your Light Tank can sprint straight through!'
  },
  puzzle_03: {
    name: 'Shells Before Steel',
    mechanicTag: 'Indirect Combo',
    objectiveSummary: 'Destroy the enemy Iron Walker in 1 turn',
    hintText:
      'Ramming a healthy Iron Walker with a Light Tank invites a brutal counter. Soften it from range with your Howitzer, then sweep cleanly.'
  },
  puzzle_04: {
    name: 'Clipped Wings',
    mechanicTag: 'Anti-Air Counter',
    objectiveSummary: 'Shoot down the enemy Gunship in 1 turn',
    hintText:
      'Quad Flak Cannons shred air targets—one full salvo clears the sky outright.'
  },
  puzzle_05: {
    name: 'Ridge Strike',
    mechanicTag: 'Mountain Crossing',
    objectiveSummary: 'Cross the ridge and destroy the enemy Howitzer in 1 turn',
    hintText:
      'Tanks cannot climb peaks, but Heavy Exo troops cross mountains directly to crush fragile enemy artillery!'
  },
  puzzle_06: {
    name: 'Turbine Crossing',
    mechanicTag: 'River Skim',
    objectiveSummary: 'Cross the river and destroy the enemy Rocket Battery in 1 turn',
    hintText:
      'Standard armor stalls at wide rivers, while Hover Assaults spend just 1 movement per water hex to dive straight into the rear!'
  },
  puzzle_07: {
    name: 'Mended Fold',
    mechanicTag: 'Unit Join',
    objectiveSummary: 'Join two half-HP Light Tanks and one-shot the enemy Supply Rig in 2 turns',
    hintText:
      'Half-strength Light Tanks lack punch. Join them into a full-HP tank on Turn 1, then crush the enemy Supply Rig in a single blow on Turn 2!'
  },
  puzzle_08: {
    name: 'Express Banner',
    mechanicTag: 'Transport Rush',
    objectiveSummary: 'Ferry Infantry and capture the enemy HQ (5, 1) within 3 turns',
    hintText:
      'Infantry walk too slowly alone. Load them into the Supply Rig, race down the road to drop them onto the enemy HQ, and finish the capture!'
  },
  puzzle_09: {
    name: 'Last Three Shells',
    mechanicTag: 'Field Resupply',
    objectiveSummary: 'Resupply the empty Behemoth Tank and destroy the Iron Walker in 1 turn',
    hintText:
      'Your Behemoth’s main gun is dry (0 ammo). Pull the Supply Rig alongside to Supply first, then blast the enemy Walker apart!'
  },
  puzzle_10: {
    name: 'Brass Breach',
    mechanicTag: 'Wall Breaker',
    objectiveSummary: 'Smash the 99 HP Pipe Seam with Dolly’s drill and kill the enemy Howitzer in 1 turn',
    hintText:
      'Pipe walls seal the path, but Dolly’s CO Rig deals double damage to Pipe Seams—drill through (2, 1) so your Light Tank can rush the gap!'
  },
  puzzle_11: {
    name: 'Pierce the Mist',
    mechanicTag: 'Fog Recon',
    objectiveSummary: 'Spot the hidden forest battery and destroy it from range in 1 turn',
    hintText:
      'Enemies in forests only reveal to adjacent units. Sprint your Recon Car up to the tree line to spot them, then let the Rocket Battery snipe!'
  },
  puzzle_12: {
    name: 'Timber Stride',
    mechanicTag: 'Forest Mobility',
    objectiveSummary: 'Cut through the woods and destroy the enemy Hover Assault in 1 turn',
    hintText:
      'Tracked units crawl through dense woods, but Iron Walkers spend only 1 movement per forest hex—stride straight in!'
  },
  puzzle_13: {
    name: 'Tenth of Victory',
    mechanicTag: 'Com Tower Boost',
    objectiveSummary: 'Capture the Com Tower for a damage boost and destroy the Light Tank in 2 turns',
    hintText:
      'Use Infantry to capture the Com Tower over two turns (+10% army attack), giving your Light Tank just enough punch to one-shot the enemy!'
  },
  puzzle_14: {
    name: 'Five-Hex Thunder',
    mechanicTag: 'Long-Range Sweep',
    objectiveSummary: 'Destroy both fragile enemy batteries across the river in 1 turn',
    hintText:
      'Rocket Batteries reach 5 hexes away. Pair long-range fire with a river-skimming Hover Assault to wipe both batteries in one turn.'
  },
  puzzle_15: {
    name: 'Heavy Detour',
    mechanicTag: 'Behemoth Weight',
    objectiveSummary: 'Bypass the impassable drawbridge and destroy the enemy Iron Walker in 1 turn',
    hintText:
      'A Behemoth Tank is too heavy for the Drawbridge (D). Route north over the stone bridge (#) and seal the kill in one shot!'
  },
  puzzle_16: {
    name: 'David vs. Goliath',
    mechanicTag: 'Anti-Behemoth',
    objectiveSummary: 'Combine rockets and Gunships to bring down the enemy Behemoth in 1 turn',
    hintText:
      'Never duel a Behemoth head-on with light armor. Hammer it from afar with the Rocket Battery, then let both Gunships finish the hunt!'
  },
  puzzle_17: {
    name: 'Blazing Iron Fist',
    mechanicTag: 'CO Rig Aura',
    objectiveSummary: 'Use Blaze’s +10% direct-fire aura and elite rig bonus to sweep in 1 turn',
    hintText:
      'With Blaze’s rig deployed, your whole army gains +10% direct attack—plus +10% elite power on his own rig to punch straight through!'
  },
  puzzle_18: {
    name: 'Slipstream Cut',
    mechanicTag: 'Ignore ZOC',
    objectiveSummary: 'Glide past ZOC with Celine to kill the Rocket Battery, and shell the blocking tank in 1 turn',
    hintText:
      'With Celine’s rig on the field, Hover Assaults ignore hard ZOC! Glide right past the enemy tank to wreck the Rocket Battery, then clear the tank with your Howitzer!'
  },
  puzzle_19: {
    name: 'Verdant Volley',
    mechanicTag: 'Artillery Net',
    objectiveSummary: 'Leverage Hilda’s +20% indirect bonus to wipe the enemy armor in 1 turn',
    hintText:
      'Hilda’s CO Rig boosts all indirect firepower by +20%—cross-fire with your Howitzer and Rocket Battery to clear the board!'
  },
  puzzle_20: {
    name: 'Final Foldout',
    mechanicTag: 'Master Medley',
    objectiveSummary: 'Chain Supply, Dolly’s breach, artillery softening, and forest stride to win in 1 turn',
    hintText:
      'Resupply Dolly’s empty Behemoth → drill through the 99 HP Pipe Seam → soften from range with the Howitzer → stride through the gap and forest with the Iron Walker!'
  }
};
