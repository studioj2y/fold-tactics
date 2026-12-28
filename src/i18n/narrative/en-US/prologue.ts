import type { LocalizedProloguePack } from '../types';

export const EN_US_PROLOGUE: LocalizedProloguePack = {
  world: {
    static_calamity: {
      eraLabel: '30 Years Before the New Era',
      title: 'The Static Calamity · A Continent Folded in Five',
      lines: [
        'Thirty years ago, a high-altitude electromagnetic storm swept across Foldland and melted the delicate silicon circuits of the old world overnight.',
        'Skyward relay towers went dark one by one, and a once-united realm cracked along its creases into five folded realms guarding their own hearths.'
      ]
    },
    kerosene_age: {
      eraLabel: 'New Era Year 1 — Present',
      title: 'The Kerosene Age · Gears & Papercraft Ordnance',
      lines: [
        'In a world without microchips, artisans bolted civilization back together with brass linkages, steam boilers, and thick laminated cardstock.',
        'Treads roar up folded ridges while oiled-paper umbrellas and hand-painted wind vanes chart the clouds—four nations forging a new order in the warm scent of machine oil.'
      ]
    },
    old_silicon_mystery: {
      eraLabel: 'Gathering Storm',
      title: 'Old-Silicon Embers · Smoke on the Eastern Rails',
      lines: [
        'Buried beneath volcanic rock and ancient tower foundations, a handful of "Old-Silicon Shards" survived the Calamity, pulsing faintly under beds of coal ash.',
        'Black smoke thickens along the eastern rail lines—and with the first cannon blast at the border bridge, all five powers are drawn onto the same board.'
      ]
    }
  },
  factions: {
    faction_crimson: {
      name: 'Crimson Forge',
      tagline: 'Ironclad Industry',
      geography: 'Red volcanic plateaus and roaring heavy-foundry boilers in the west',
      summary:
        'The fiercest, most fiercely loyal heavy-industry confederation in the west, where the air smells of rosin flux and fresh hearth-baked wheatcakes. Their creed is plain: stack the armor thick, swing hard, and if there is no road ahead, drill one yourself.',
      motto: 'Thick armor, heavy fists—and if the road runs out, break out the drill and make a new one!',
      tacticalTraits: ['Heavy Breakthrough', 'High-Impact Fire', 'Frontal Breach'],
      featuredRoles: {
        blaze: 'Heavy Vanguard',
        dolly: 'Demolition Sapper'
      }
    },
    faction_verdant: {
      name: 'Verdant Watch',
      tagline: 'Mistwood Sentinels',
      geography: 'Fog-wrapped pine forests, sheer cliffs, and wind-tuned tundra batteries in the northwest',
      summary:
        'An ancient council keeping vigil over the northwestern mistwoods. Mischievous scouts dance through pine shadows to tease lumbering armor while a blind artillery chief reads the wind through brass horns—always hearing the storm before outsiders do.',
      motto: 'Fog blinds the eye, never the ear; a single falling pine needle reveals the wind of the whole field.',
      tacticalTraits: ['Woodland Stealth', 'Long-Range Barrage', 'Vision Denial'],
      featuredRoles: {
        robin: 'Mistwood Scout',
        hilda: 'Acoustic Artillery'
      }
    },
    faction_azure: {
      name: 'Azure Skyfleet',
      tagline: 'Fjord Skyports',
      geography: 'Silver-blue river deltas, salt fjord winds, and cliffside glider strips in the north',
      summary:
        'A free skyport union spanning the northern fjords. Its young ace treats low-altitude speed signs as decoration, while a veteran weather master brews old tea beneath an oiled-paper umbrella—shielding the next generation as they launch at full throttle even in acid rain.',
      motto: 'So long as the runway holds and the wind still blows, the sky belongs to whoever pushes the throttle all the way forward.',
      tacticalTraits: ['Air Supremacy', 'Weather Mastery', 'Skyport Raids'],
      featuredRoles: {
        celine: 'Ace Pilot',
        noah: 'Weather Veteran'
      }
    },
    faction_amber: {
      name: 'Amber Guild',
      tagline: 'Mercantile Wetlands',
      geography: 'Golden canal docks, gilded abacus exchanges, and bubbling industrial marshes in the south',
      summary:
        'A mercantile republic that writes margins, odds, and supply schedules into daily life. Their heiress may nag over depreciation ledgers, yet her treasury supply rigs always roar into the marsh before an ally runs dry—quietly topping off a certain gambler\'s fuel tank along the way.',
      motto: 'The sharper the ledger, the fuller the fuel tanks—and the bolder the gamble at the front.',
      tacticalTraits: ['Marsh Hovercraft', 'Deep War Chest', 'Sustained Logistics'],
      featuredRoles: {
        claudia: 'Munitions Heiress',
        seven: 'High-Stakes Raider'
      }
    },
    faction_soot: {
      name: 'Soot Syndicate',
      tagline: 'Old-Silicon Consortium',
      geography: 'Black-iron chimneys, ash-swept rail networks, and humming amplifier towers in the east',
      summary:
        'An enigmatic consortium coiled along the eastern rail belt. A top-hatted showman curtains the field in coal smoke, a kindly matron repairs armor beside the furnace, and behind high walls a cold calculating mind gathers Foldland\'s Old-Silicon Shards into one seamless model.',
      motto: 'Behind velvet smoke lie cold iron rails—and at the end of the line ticks the countdown of Old Silicon.',
      tacticalTraits: ['Railgun Behemoth', 'Tower Amplification', 'Heavy Mech Lines'],
      featuredRoles: {
        cinder: 'Smog Vanguard',
        cog: 'Rail Workshop',
        zero: 'Classified · Central Mind'
      }
    }
  },
  finale: {
    volume_one_finale: {
      eyebrow: 'Volume I · Soot & White Feather',
      subtitle: 'Unfold the board and command a five-nation campaign steeped in tea and gunsmoke'
    }
  }
};
