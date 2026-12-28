import type { LocalizedMissionBriefing } from '../types';

export const EN_US_BRIEFINGS: Readonly<Record<string, LocalizedMissionBriefing>> = {
  prologue_0_1: {
    title: 'Prologue 0-1 · Rivet Rookie',
    subtitle: 'Crimson East Iron Bridge · Outpost Skirmish',
    commandNote:
      'Syndicate scouts have already crossed the eastern iron bridge. Secure the forest cover west of the crossing to absorb the first blow, then push across with Light Tanks and Assault Infantry to seize the enemy HQ at [9, 1]. Incidentally, Captain Blaze\'s five-page briefing is still folded in his glovebox.',
    tacticalTips: [
      'Park Light Tanks in forests or cities for terrain defense—never take the first salvo on exposed open road.',
      'The enemy has no production base here; wipe out all three bridgehead units or capture HQ [9, 1] with infantry for a fast win.'
    ],
    hotspots: [
      {
        label: 'Allied HQ Hangar',
        detail: 'Crimson outpost command post; repairs and resupplies stationed or adjacent ground units each turn.'
      },
      {
        label: 'East Bridgehead Approach',
        detail: 'The narrow road choked by the enemy vanguard Light Tank; crossing the span puts you in immediate range.'
      },
      {
        label: 'Enemy HQ',
        detail: 'Syndicate forward headquarters—capturing this tile with infantry brings the skirmish to an early close.'
      }
    ]
  },

  prologue_0_2: {
    title: 'Prologue 0-2 · Ironwall Line',
    subtitle: 'Redrock Gorge · Six-Day Holdout',
    commandNote:
      'The enemy holds an active Factory and fast Recon Cars. Do not chase them past the gorge mouth; anchor the chokepoint between the ridges and pipe walls while your Howitzer wears down their spearhead. Incidentally, Miss Dolly, kindly stop setting brass drill bits beside the teacups.',
    tacticalTips: [
      'Wedge Light Tanks across the gorge road and forest edge to screen your Howitzer; Recon Cars shatter if they rush the bottleneck.',
      'You win automatically by holding your HQ at [0, 1] through the end of Day 6—no reckless pursuit required.'
    ],
    hotspots: [
      {
        label: 'Apex Spiral Hangar',
        detail: 'Your headquarters and sapper depot; if this tile falls, the entire Redrock defensive line collapses.'
      },
      {
        label: 'Gorge Chokepoint',
        detail: 'A natural funnel pinched between northern and southern pipe walls—ideal for rotating heavy armor in front of artillery.'
      },
      {
        label: 'Enemy Eastern HQ',
        detail: 'Madam Cog\'s eastern field command, fed continuously by reinforcements rolling out of the western Factory.'
      }
    ]
  },

  prologue_0_3: {
    title: 'Prologue 0-3 · Vanguard Crossing',
    subtitle: 'Outpost Bridge Town · Dual-CO Artillery Break',
    commandNote:
      'Enemy artillery is tucked behind an infantry screen blocking the crossings. Slip high-speed Recon Cars around enemy zones of control into the battery\'s blind spot while infantry seize the bridges and take HQ [10, 2] within 10 days. Incidentally, trading nicknames does not count toward battle honors.',
    tacticalTips: [
      'Flank with Recon Cars to hit enemy Howitzers at point-blank range and collapse their long-range lockdown in a single turn.',
      'This stage introduces a 10-day limit and Dual-CO swapping—use Robin to slip through the flanks and Blaze to punch through the center.'
    ],
    hotspots: [
      {
        label: 'Central Vanguard Ridge',
        detail: 'Staging ground for the Verdant scout detachment, poised to pivot toward either the north or south iron bridge.'
      },
      {
        label: 'Enemy Bridgehead Screen',
        detail: 'East-bank crossing locked down by infantry and artillery; avoid trading hits in a traffic jam on the narrow span.'
      },
      {
        label: 'Enemy HQ',
        detail: 'Syndicate command post sheltered behind the gun line; it must fall before the 10-day deadline expires.'
      }
    ]
  },

  campaign_1_1: {
    title: 'Act I · 1-1 · Mist Outpost',
    subtitle: 'Whispering Pines · Fog Recon & Acoustic Artillery',
    commandNote:
      'Dense fog conceals unscouted enemies inside forests. Send infantry onto high ground or seize the northern Com Tower at [1, 1] to open vision before clearing hidden ambushes safely with Howitzers. Incidentally, fog does not hide anyone\'s error rate.',
    tacticalTips: [
      'Infantry climbing the mountain at [3, 5] gain bonus vision—the cheapest lookout post for piercing the mistwoods.',
      'Capturing the northern [1, 1] and southern [10, 5] Com Towers boosts both army-wide firepower and battlefield sight.'
    ],
    hotspots: [
      {
        label: 'North Bank Com Tower',
        detail: 'Amplifier tower near your northern starting line; capturing it immediately lifts firepower and vision across the force.'
      },
      {
        label: 'Lookout Ridge',
        detail: 'Mountain overlook commanding the valley—one infantry squad on top reveals enemy movement across the opposite pines.'
      },
      {
        label: 'Mistwood Enemy HQ',
        detail: 'Enemy command post tucked deep in the northeastern pine canopy; capture it before the end of Day 12.'
      }
    ],
    cgBanner: {
      title: 'Mist Outpost · Listening to the Pines',
      caption:
        'Pale blue morning fog curls through miniature pines as lantern-warm recon beams sweep the canopy and brass acoustic horns translate the wind into coordinates.'
    }
  },

  campaign_1_2: {
    title: 'Act I · 1-2 · Skyward Rotors',
    subtitle: 'Acid Bay Airfield · Air Superiority Clash',
    commandNote:
      'Acid Rain drains extra fuel every turn. Capture the western forward Airport at [3, 2] immediately to anchor air resupply, pair Flak Cannons against hostile Gunships, and send Hover Assault rigs through the marsh shortcut at [4, 4]. Incidentally, speed-limit signs do not apply to the delivery of this memo.',
    tacticalTips: [
      'Airports repair and refuel air units exclusively—keep your high-mobility Gunships out of enemy Flak Cannon ambushes.',
      'Swap to Noah during Acid Rain to blunt the weather\'s fuel drag, then switch back to Celine for an all-out airport strike.'
    ],
    hotspots: [
      {
        label: 'Forward Airport',
        detail: 'The north shore\'s sole forward airstrip—vital for producing fresh air wings and patching up battered Gunships.'
      },
      {
        label: 'Marsh Shortcut',
        detail: 'Shallow bog that bogs down wheels and treads alike, letting Hover Assault units skim straight into the enemy flank.'
      },
      {
        label: 'Enemy HQ',
        detail: 'Syndicate command post on the eastern rim of Azure Bay, guarded by Flak Cannons and a steady Factory line.'
      }
    ]
  },

  campaign_1_3: {
    title: 'Act I · 1-3 · Smog Conduits',
    subtitle: 'Brass Canal Wall · Pipe Seam Breach',
    commandNote:
      'Heavy smog cuts visibility while Brass Pipe Walls block movement completely. Focus Rocket Batteries and heavy armor on the northern and southern 99 HP Pipe Seams to punch openings, then leverage Amber Guild funds to expand steadily. Incidentally, forward the demolition invoice straight to the Syndicate.',
    tacticalTips: [
      'Let Rocket Batteries shell the Pipe Seams from safe range so your frontline tanks stay at full health for the breach.',
      'Do not rush blindly through a freshly cracked seam—scout behind the smog first to spot waiting Rocket Batteries.'
    ],
    hotspots: [
      {
        label: 'North Pipe Seam (99 HP)',
        detail: 'The northern 99 HP weak joint in the brass wall; shattering it opens a direct road straight to the enemy Factory.'
      },
      {
        label: 'South Pipe Seam (99 HP)',
        detail: 'The southern 99 HP seam; breaking through lets Heavy Exos and infantry sweep up the nearby Com Tower and Airport.'
      },
      {
        label: 'Enemy HQ',
        detail: 'Syndicate regional hub behind the conduit wall; crack the barrier and envelop it within 15 days.'
      }
    ]
  },

  campaign_1_4: {
    title: 'Act I · 1-4 · Marshland Gambit',
    subtitle: 'Amber Bog · Hover Flank Operation',
    commandNote:
      'Violet industrial marshland drags tracked armor to a crawl. Unleash Hover Assault units along the wetland flanks with Supply Rigs right behind them, and strike straight for the eastern enemy HQ at [13, 2]. Incidentally, Mister Seven\'s IOUs have now been bound in their own dedicated volume.',
    tacticalTips: [
      'Hover Assault rigs spend only 1 movement point in marsh and river tiles—your trump card for bypassing center-bridge armor.',
      'Madam Cog\'s field repairs are relentless; concentrate fire to finish wounded targets rather than letting them limp back to mend.'
    ],
    hotspots: [
      {
        label: 'High Roller Hangar',
        detail: 'Seven\'s starting staging ground and chip vault, also linking your northern Light Tanks to the bridge approach.'
      },
      {
        label: 'Hover Marsh Channel',
        detail: 'A wet shortcut letting hover squads skim straight to the eastern bank and sidestep the central Iron Walker line.'
      },
      {
        label: 'Enemy HQ',
        detail: 'Hostile command post in the northeastern corner of the marsh; flanking from the northeast clears the 12-day mark fastest.'
      }
    ]
  },

  campaign_2_1: {
    title: 'Act II · 2-1 · Tower Contest',
    subtitle: 'Relay River Valley · Three-Tower Signal Clash',
    commandNote:
      'Three Com Towers line the central valley at [7, 2], [7, 5], and [7, 8], each delivering a major army-wide firepower boost. Race for them with Gunships and Hover Assault units, then shell the far bank and take HQ [15, 2]. Incidentally, wedging soda cans into a cockpit does not qualify as shock absorption.',
    tacticalTips: [
      'Each Com Tower grants +10% attack and +3 vision; holding at least two lets you dominate every firing lane across the river.',
      'Let Hilda anchor calibrated long-range volleys, then swap to Celine whenever you need to shred flak and snatch a tower.'
    ],
    hotspots: [
      {
        label: 'North Com Tower',
        detail: 'Road-bend amplifier on the northern flank—the closest tower to both armies\' opening march and first to be contested.'
      },
      {
        label: 'Central Com Tower',
        detail: 'Hub tower just east of the main bridge; the decisive firepower multiplier in any frontal slugfest.'
      },
      {
        label: 'South Com Tower',
        detail: 'Amplifier beside the southern Airport; seizing it opens a clean follow-up capture of the forward airstrip.'
      },
      {
        label: 'Enemy HQ',
        detail: 'Eastern headquarters watched over by anomalous signal traffic; break through and claim it within 14 days.'
      }
    ]
  },

  campaign_2_2: {
    title: 'Act II · 2-2 · Twin Roar',
    subtitle: 'Eastern Bastion · Dual-Rig Iron Assault',
    commandNote:
      'Three Pipe Seams seal off the entire eastern front. Deploy Blaze and Dolly\'s twin signature rigs to crack the central seam at [7, 5], chain a Dual-CO surge straight through the gap, and seize HQ [15, 2] within 12 days. Incidentally, this mission\'s caramel pudding has been logged under standard rations.',
    tacticalTips: [
      'With both signature rigs active and meters full, unleash back-to-back turns of devastating Tag assault.',
      'Crack the central seam at [7, 5] and northern breach first, watching closely for overlapping enemy Rocket Battery zones behind the wall.'
    ],
    hotspots: [
      {
        label: 'Twin-Rig Hangar',
        detail: 'Launch depot for the Crimson Forge siblings; generous funding supports continuous heavy production on every lane.'
      },
      {
        label: 'Central Seam Bastion',
        detail: 'Center 99 HP pipe seam leading straight into the fortress interior—breach it to slice into the enemy artillery flank.'
      },
      {
        label: 'Enemy HQ',
        detail: 'Command core buried behind triple conduit walls; storm and capture it inside the 12-day window.'
      }
    ]
  },

  campaign_2_3: {
    title: 'Act II · 2-3 · White Feather Sortie',
    subtitle: 'Frontline Causeway · The Foldout Tactician Revealed',
    commandNote:
      'Zero and his 25,000G "Doomsday Colossus" are advancing down the main causeway. Seize the northwestern Airport at [4, 2] to sustain air sorties while "White Feather Herald" leads our full force straight through his calculated suppression to HQ [17, 2]. Incidentally, I am leaving the binder behind this time.',
    tacticalTips: [
      'The Doomsday Colossus shrugs off reckless frontal hits—strip its armor with Rocket Batteries first, then converge with air and ground squads.',
      'Protect your Supply Rigs and forward air wing; overwhelm Zero\'s HQ at [17, 2] before Day 15 ends.'
    ],
    hotspots: [
      {
        label: 'Northwest Airport',
        detail: 'Forward airstrip hugging the main flight corridor; holding it decides whether your air wing can keep flying and refueling.'
      },
      {
        label: 'Doomsday Colossus Sector',
        detail: 'Central crossroads anchored by Zero\'s super-heavy flagship; feeding piecemeal units into its range only hands over momentum.'
      },
      {
        label: 'Zero\'s HQ',
        detail: 'Easternmost anchor of the Syndicate\'s central position; capturing it or routing all hostiles opens the road to the final rail line.'
      }
    ],
    cgBanner: {
      title: 'The Foldout Tactician · White Feather Emerges',
      caption:
        'As pages close and dust settles, a snow-white tank mothballed for three years glides out of the hangar toward a miniature highway shadowed by black iron.'
    }
  },

  campaign_2_4: {
    title: 'Act II · 2-4 · Behemoth on the Rails',
    subtitle: 'Rail Behemoth Terminus · Three-Car Railgun Showdown',
    commandNote:
      'The three-car railgun behemoth "Thunderclap" is steaming west along Row 5 at full pressure. Before it crashes into the Western Terminus at [2, 5], focus artillery and air strikes to shatter the "Railgun Turret Car." Incidentally, today\'s ledger does not need to be filed back at headquarters.',
    tacticalTips: [
      'Destroying the "Armored Locomotive" halts the train permanently, wrecking the "Steam Boiler Car" slows its reload, and demolishing the "Railgun Turret Car" wins immediately.',
      'Watch the red barrage warning tiles to pull high-value squads clear, and claim the Northern Airport at [6, 2] for nonstop Gunship strikes.'
    ],
    hotspots: [
      {
        label: 'Western Terminus',
        detail: 'The final stop on the rail line—if the "Thunderclap" locomotive reaches this tile, the entire front is lost.'
      },
      {
        label: 'Northern Airport',
        detail: 'Airborne springboard north of the tracks; holding it lets Gunships dive-bomb the railcars turn after turn.'
      },
      {
        label: 'Thunderclap Rail Line',
        detail: 'Starting line of the three-car rail behemoth: break the locomotive to stop it, the boiler to slow it, and the turret car to win.'
      }
    ],
    cgBanner: {
      title: 'Final Showdown · Behemoth on the Rails',
      caption:
        'Scalding steam billows over folded paper tracks as three black-iron cars spit ember-orange fire toward the station—where twelve banners stand side by side.'
    }
  }
};
