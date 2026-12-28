import type { LocalizedCampaignMapNarrative } from '../types';

export const EN_US_CAMPAIGNS: Readonly<Record<string, LocalizedCampaignMapNarrative>> = {
  prologue_0_1: {
    chapterLabel: 'Prologue · Letters from the Border',
    objectiveText: 'Wipe out the Soot Syndicate outpost or capture the enemy HQ',
    bonusStamp: {
      title: 'Crisp Fold',
      description: 'Clear your first battle with zero units lost'
    },
    intro: [
      'Welcome aboard, Staff Officer. I am Field Secretary Ariel. Fresh black tea is steeped—though the sign-off forms can wait until this skirmish is over.',
      'Hah! Who drinks tea on day one?! Those Soot punks already stepped onto the east iron bridge. Tighten your rivets and warm up with me head-on!',
      'Allow me to tip my hat, brave champions of the Crimson Forge. Tell me—does this opening salute suit your palate?',
      'That top-hatted windbag talks too sweet! Grab a hammer and smash those tin cans on the bridgehead—let us see if he keeps grinning!',
      'Tanks are fueled, and the western woods make a sound foothold. Also, Captain Blaze—please stop rolling five-page briefings into a baton.',
      'Hear that, rookie? She even polices paper tubes! Five pages put me right to sleep anyway. Come on—let us sign her receipt with our fists!'
    ],
    outro: [
      'Now that hits the spot! Right-arm hydraulics are finally warm, and Mister Top Hat bolted faster than a steam locomotive!',
      'A splendid opening act. Alas, the curtain has barely risen—soon enough, you will learn why the eastern fog hangs so thick.',
      'Captain, we pulled charred crystal strips from their dispatch box. They bear pre-Static Cataclysm Old-Silicon circuits from thirty years ago.',
      'Old-Silicon shards? Those should have burned to dust decades back! Wait... you mean those guys were just the appetizer?',
      'The cipher points to Redrock Gorge. Dolly and her sappers have already dug in at the mouth. Pen capped—let us move out.'
    ],
    hints: [
      'A quick note: pointy-top hexes are equidistant in all six directions. Roads cost no extra movement, and forests grant 2-star defense. Rout the outpost or capture the enemy HQ to win.',
      'That red dashed ring is an enemy melee armor Zone of Control—step in and you slam on the brakes! Grab the bridgehead woods first, let them charge in, then surround and flatten them!',
      'Starting Day 3, click your empty HQ (0, 1) to sortie your CO Rig for free and activate your army-wide daily bonus. Please do not forget.'
    ],
    battleQuips: [
      'Crimson Baron rolling out! Watch closely, rookie—this is the romance of hammering rivets straight into the dirt!',
      'Nice work! Lock down the forest cover and press them face-to-face—do not give them room to breathe!'
    ]
  },

  prologue_0_2: {
    chapterLabel: 'Prologue · Letters from the Border',
    objectiveText: 'Hold the line through the end of Day 6 (protect your HQ)',
    bonusStamp: {
      title: 'Brass Rebound',
      description: 'Destroy at least 3 enemy units while holding the line'
    },
    intro: [
      'Thump-thump—all done! Before dawn I carved three staggered bunkers across Redrock Gorge! Big Bro, tell me that is not slicker than your hammer!',
      'Hey, Dolly! You chewed up half the supply road too—how am I supposed to roll my heavy tank out there?!',
      'It is called a cork-in-the-bottle trap! They are charging the gorge with Recon Cars—plug the choke point and let them kiss a brass drill!',
      'Miss Dolly submitted her report as three wrench scratches on oiled paper, yet the fortifications are exact. Howitzers are set; hold six days for relief.',
      'Fine, nobody beats you at digging holes! Rookie, let us help the kid lock down this pass for six days and watch their convoy smash its nose!',
      'Caramel pudding is chilling in the trunk—hold all six days, and whoever grabs the biggest spoonful gets their hull tapped by my drill!'
    ],
    outro: [
      'Click-clack—Day 6 wrapped! Their Recon Cars got banged up so badly they limped all the way back east!',
      'Haha, she actually held them off with one wrench and half a pile of gravel! Saving me half a bite of pudding is only fair, right?',
      'Spoons down for a moment, you two. A scout in a fox-eared hood just vaulted the west wall with an urgent dispatch from the Verdant Watch.',
      'Yo, you big tin cans can really take a punch! Robin of the Verdant Watch—the outpost bridge town needs some tables flipped. Care to head north?'
    ],
    hints: [
      'Note that Infantry and Howitzers project no Zone of Control. Stagger your two Light Tanks two hexes apart at the choke point to link their red rings and seal off enemy Recon Cars. Hold through Day 6 to win.',
      'Click! Howitzers fire at range 2–3, but cannot shoot after moving. Park yours snug behind the Light Tanks’ ZOC iron wall and shell away!',
      'Ding-dong! Click your empty HQ at (0, 1) to sortie the Sky-Drill Spiral for free—boosts offense and defense across mountains and marsh!'
    ],
    battleQuips: [
      'Whirrr—Sky-Drill Spiral breaking ground! Where there is no door, I drill one myself!',
      'Stay behind that drill, Dolly—Big Bro and the Crimson Baron will soak the rest of their shells!',
      'Halfway there! Have the Supply Rig top off the ammo—two more days and this ironwall line is ours!'
    ]
  },

  prologue_0_3: {
    chapterLabel: 'Prologue · Letters from the Border',
    objectiveText: 'Flank and smash the enemy battery, then capture HQ (10, 2) within 10 days',
    bonusStamp: {
      title: 'Flash Capture',
      description: 'Win by capturing the enemy HQ'
    },
    intro: [
      'Tsk, tsk—Crimson Forge marches so loud the squirrels pack up three miles ahead! That bridge town is bristling with heavy guns; a tin-can charge will sting.',
      'Sharp tongue for a little fox! Then tell me—with Infantry screening their artillery, how else do we break through?',
      'Infantry are slow and stare straight ahead. A wheeled Recon Car slips right past their ribs in a blink—watch closely, Ironhead!',
      'Oh? A Verdant Watch skirmisher moonlighting as Crimson Forge’s vanguard? Then I shall raise the gun decks and await your flanking recital.',
      'Transport routes and bridge crossings are marked in red ink. An eastern cold snap will freeze the bridge supply line in ten days—take their HQ before then.',
      'Deal! Little fox weaves through the shadows while I hold the front steady. Let us show Mister Top Hat what teamwork looks like!'
    ],
    outro: [
      'Hahaha! Watching you curve right under their Infantry’s noses and wreck those guns—alright, I am sold!',
      'Feels pretty good winning without headbutting steel, huh? Next time I will teach you pine-bough camo—long as the mess crew does not burn it for kindling.',
      'Cookfire smoke is rising over the bridge town again. The Verdant Watch just sent a pine-wax sealed invitation—Commander Hilda awaits us outside the northern Mistwoods.',
      'Huh, Hilda almost never invites guests for tea. Soot Syndicate must be brewing trouble in the woods—grab the pinecone biscuits, let us move!'
    ],
    hints: [
      'They set up a stiff front-Infantry, back-Howitzer formation! Slip behind them, smash the battery, and capture HQ (10, 2) within 10 days!',
      'Remember, light Infantry have no Zone of Control! Zip your Recon Car right past them to wreck the Howitzers up close, and ferry Infantry in with the Supply Rig to cap!'
    ],
    battleQuips: [
      'Crimson Baron holding the line! Run wild in their backfield, little fox—nobody gets past me up front!',
      'Gale Fox into the trees! Saw me a second ago? Blink twice and I am gone!',
      'Tagging in the fox! Strike while the iron is hot and turn their rear line upside down!',
      'Their firing lanes are exposed! Pin them with Light Tank ZOC and send Infantry straight for the HQ!'
    ]
  },

  campaign_1_1: {
    chapterLabel: 'Act I · Tour of the Four Nations',
    objectiveText: 'Pierce the fog to uncover woodland ambushes and capture HQ (10, 2) within 12 days',
    bonusStamp: {
      title: 'Canopy Sweep',
      description: 'Destroy at least 4 enemy units in the fog'
    },
    intro: [
      'Honored guests, welcome to tea in the Verdant Mistwoods. Accept this veil of fog and black ash as an intermission gift—and do mind the footnotes underfoot.',
      'Bah! Smoking out our forest and calling it a tea party! Hilda, their batteries across the river have tucked straight into the fog!',
      '...Easy, Robin. Fog blinds the eye, never the ear. Pine twigs still snap, and treads still groan through wet mud.',
      'There is a Com Tower on both the north and south banks. Seize them before pushing in to cut losses in half—and yes, tea chills fast in this mist.',
      'Lady Silent Thunder herself graces the field? Today’s performance is truly blessed with distinguished company.',
      '...Light breeze, clean echoes. Robin, borrow me a pair of eyes from the treetops. Leave the rest to the Sky-Ear.'
    ],
    outro: [
      'A brilliant three-part concerto, true to your name. Permit me to draw the curtain and take my bow—until Act Two, Commander Hilda.',
      'Pfft, still striking a bow while running away! At least with that soot blown clear, the pines smell right again.',
      '...He was measuring our tempo. From tonight on, the Verdant Watch flies beside you. Wait—sour thunder is rolling in from the southern coast.',
      'Urgent wire from Azure Skyfleet’s coastal airport: Soot gunships are swarming in acid rain. Celine and Old Man Noah are holding the deck—we head south at once.'
    ],
    hints: [
      'Fog of War covers the Mistwoods! Send Recon Cars (Vision 5), put Infantry on the ridge (3, 5) (+2 Vision), or grab Com Tower (1, 1) to light up the far bank!',
      '...Ground units hidden in forests only appear when adjacent; stumbling into them triggers an ambush stop. Scout first, then clear them with Howitzers.'
    ],
    battleQuips: [
      'Gale Fox in the pines! I know every trunk in these woods—good luck hiding under my nose!',
      '...Sky-Ear calibrated. Wherever the wind carries their sound, my shells will land.',
      '...Robin lit the coordinates. Now, please—keep quiet.',
      'Have the Recon Car check the tree line before firing—do not walk our main force blind into an ambush.'
    ]
  },

  campaign_1_2: {
    chapterLabel: 'Act I · Tour of the Four Nations',
    objectiveText: 'Seize the airport in acid rain, counter enemy gunships with flak, and capture HQ (12, 2)',
    bonusStamp: {
      title: 'Sky Hub Control',
      description: 'Hold at least 2 Airports when clearing the mission'
    },
    intro: [
      'Nerve of those soot buckets, raiding our airport under acid rain! Good thing the low-altitude speed signs blew away—Old Man, I am taking Azure Falcon to claim the lane!',
      'Foolishness! In acid clouds this thick, fuel drains faster than hot tea—your scarf will not last three loops before you drop!',
      'If I drop, you will just catch me under that paper umbrella anyway! Let them choke the runway and Azure Skyfleet loses its wings.',
      'Kids today have no filter on their mouths! Fine—I will pour a pot and watch the cloud pressure. Holler when you need a handoff!',
      'The west bridgehead woods suit flak ambushes. Retake the airport before crossing—and Miss Celine, your citrus soda is already iced in the hangar.',
      'Secretary Ariel always knows best! Come on, Old Man—race you through the acid front!'
    ],
    outro: [
      'High lane reclaimed! Full throttle—nothing beats leaving ground-bound iron turtles choking in my slipstream!',
      'Hmph. Had I not pressed the cloud front down half a notch, your tailfin would be missing two coats of paint. Even the clouds do not rush.',
      'The acid front is drifting east and the runways are clear. Dry your coats up in the control tower while I reconcile the resupply manifest.',
      'Count on Secretary Ariel to spoil us! Come on, Old Man—let us brew a hot pot and see who keeps hammering the southern telegraph.'
    ],
    hints: [
      'Acid rain and fog are rolling in! Seize Airport (3, 2) to build and resupply Gunships, and hide Flak Cannons in the woods and bridgehead to shred enemy rotors!',
      'Do not get greedy in the clouds! Acid rain doubles air fuel burn, and only I stay immune with full mobility—tap Swap CO whenever the weather bites!'
    ],
    battleQuips: [
      'Blue Comet airborne! Climbing full burn—even acid rain cannot catch Azure Falcon’s wake!',
      'Cloudtop Throne opening the canopy! Want to bully these hotheads? Ask the storm clouds first!',
      'Wings tired already, kid? Let an old man sweep up the rest of this squall!',
      'Acid rain trims our firepower—keep Flak tight behind the rotors and lock down the central airport first!'
    ]
  },

  campaign_1_3: {
    chapterLabel: 'Act I · Tour of the Four Nations',
    objectiveText: 'Push through smog, breach the 99 HP Pipe Seams (8, 3)/(8, 7), and capture HQ (14, 4)',
    bonusStamp: {
      title: 'Clean Breach',
      description: 'Destroy at least 1 Pipe Seam'
    },
    intro: [
      'How terribly rude—overnight, the Syndicate welded brass pipelines across three trade roads. My quarterly ledger is swimming in red ink.',
      'Save the tears for the ledger, Milady! Look at those two brass Pipe Seams—practically doorbells begging for a rocket barrage!',
      '(Snaps fan lightly) Fair enough. Demolition depreciation and ordnance go straight on the Syndicate’s invoice—payable with compound interest.',
      'Welcome to the Smokestack Conduit, Miss Claudia. Smog paired with brass floodgates should slow even your guild’s prized abacus.',
      'Thick smog blankets the valley, cutting frontline vision. Miss Claudia’s war chest has cleared—focus fire on those two mid-wall Pipe Seams.',
      'Haha! When the lady covers the whole tab, nobody holds back ammo—smash the door down and see what they are hoarding!'
    ],
    outro: [
      'Kaboom—whole brass pipe wall reduced to scrap! Well, Milady, how is that for demolition craftsmanship?',
      'Spectacular work, yes, except... wait! Why has everything past the wall turned into bubbling purple marsh?! My treads will depreciate twice as fast!',
      'Leaking slag from the pipes rotted the riverbed into deep bog. Treads will stall out, though Amber Guild’s own hover squad is built for it.',
      'Tch... much as I hate giving that walking stack of IOUs any satisfaction, I suppose we must haul Lucky Seven out to clear the mudflats.'
    ],
    hints: [
      'Smog cuts our vision by 1 and adds Fog of War (Baron Cinder is immune)! Focus fire to shatter the 99 HP Brass Pipe Seams at (8, 3) or (8, 7)—do not blow the schedule.',
      'From Day 3, sortie your Lead CO Rig free at HQ! Once both CO meters fill, slam Dual Strike to punch right through the wall in back-to-back turns!'
    ],
    battleQuips: [
      'Crimson Baron on deck! Stack all the brass walls you want—one punch turns them to dust!',
      'Golden Ledger out of the vault! Brought double-marshmallow hot cocoa and crates of fresh shells!',
      'Budget approved—Captain Blaze, kindly hammer every penny of interest out of their hide!',
      'The pipe seam cracked! Pour everything through the gap and tear up the Syndicate nest!'
    ]
  },

  campaign_1_4: {
    chapterLabel: 'Act I · Tour of the Four Nations',
    objectiveText: 'Flank through the marsh with Hover Assaults and supply lines; capture HQ (13, 2) within 12 days',
    bonusStamp: {
      title: 'All-In Rush',
      description: 'Clear the marsh showdown within 7 days'
    },
    intro: [
      'Woohoo—mud spray popping like champagne! Word is you signed a big contract, Milady, so tonight this marsh table belongs to the house!',
      'Your house?! Your stack of casino IOUs from last month is still unpaid—waste a single shot tonight and your fuel budget drops to zero!',
      'Relax—whenever I run dry, you always sneak a Supply Rig over anyway. Oho, that knitting lady across the creek looks friendly—let us toss her an ante!',
      'Oh my, the young lord and lady of Amber Guild? My purple knit scarf is fresh off the needles, dears, though I cannot hand over this waterway for free.',
      'She repairs as smoothly as a veteran chef tending a stove. Slip Hover Assaults around the bridges to hit her flanks, with the Supply Rig close behind.',
      'Hehe, such lively little ones! Come along then—show Madam Cog if your footwork is as crisp as fresh sheet iron!'
    ],
    outro: [
      'Jackpot 777! Skimmed straight across the bog and swept their nest—tell me those odds do not belong in next year’s prospectus, Milady!',
      'Barely settles two of your older IOUs. Still, that gear-tending matron packed up cleanly—nothing like the usual backstabbing soot brokers.',
      'Hehe, nimble hands on you little ones! Next time we meet I will bake warm loaves—bring that red-haired drill girl along too, dear!',
      'The Amber waterways are open. Ahead in the Folded Valley stand three Com Towers—at last, all four nations can gather around one war table.'
    ],
    hints: [
      'Hover Assaults (HOV) spend just 1 movement across rivers and marsh, letting you bypass bridge bottlenecks and slip behind enemy lines.',
      'Hover ammo runs fast—park adjacent to a Supply Rig (SUP) at turn start for free fuel and ammo! With Seven leading, luck variance widens to -8 to +18.',
      'On Day 3, sortie the High Roller free from HQ (1, 1)! Rolling 7 or higher on the luck die packs an extra +25% crit punch!'
    ],
    battleQuips: [
      'High Roller hitting the felt! Going all-in on this mudflat—push the chips, we roll big tonight!',
      'Golden Ledger in position! Waste one crate of shells, Seven, and I am padlocking your fuel tank!',
      'Table is red-hot—I will settle the rest of these odds personally!',
      'No marsh slows down turbine hovers! Swing down the creek to their backline—these payouts are huge!'
    ]
  },

  campaign_2_1: {
    chapterLabel: 'Act II · Soot and White Feather',
    objectiveText: 'Seize the 3 central Com Towers, leverage CO Swaps, and capture HQ (15, 2) within 14 days',
    bonusStamp: {
      title: 'Full Spectrum',
      description: 'Hold at least 2 Com Towers upon victory'
    },
    intro: [
      'Three Com Towers line the central valley—the red-ink circles mark the winning line. Also, Captain Celine, please keep citrus soda off the map table.',
      '...River wind is mild. Through the brass horn I can count every enemy Walker step across the bank. Mark coordinates from above, Celine; not a shell will miss.',
      'Relax, soda can is stowed! Full throttle—I will pluck the airport and tower tops while you call shots on those iron turtles!',
      'Allow me to tip my hat. Now that the center-stage curtain is drawn, take care—I am not the only spectator watching from the tower gallery today.',
      '...Wait. Beneath the tower pylons hums a freezing current—as if some distant spire is clocking the rhythm of our breath.',
      'Peeking without buying a ticket? Full afterburner—rip out all three tower feeds and give them nothing but static!'
    ],
    outro: [
      '...The three towers just stabilized, yet a breathless static cut into my horn. Not the Baron.',
      'Advance velocity and ordnance curves archived. ...Wait. That rear logistics cadence matches three-year-old telemetry with improbable precision.',
      'What the hell?! Voice cold as a frozen anvil, clicking our sweat and grit like beads on an abacus?!',
      'Chief Executive of the Soot Syndicate: Zero. Before the triple fortress walls ahead, your probability of victory converges to 0.03%.',
      '...Interference terminated. Zero-point-zero-three is not a valid field report; disregard it. Crimson Forge will assume vanguard per schedule.',
      '...The instant Miss Ariel’s fingers tightened on her teacup lid matched the exact half-beat that current paused.'
    ],
    hints: [
      'Send Infantry to claim the three central Com Towers at (7, 2), (7, 5), and (7, 8). Each grants +10% attack army-wide—do not yield them to the Syndicate.',
      'Tap Swap CO in the lower right before acting: let Hilda lead for artillery duels (+20% indirect attack, +1 range), then swap to me for full-burn air and hover strikes!'
    ],
    battleQuips: [
      '...Listening horn deployed. Wind steady—send your coordinates.',
      'Blue Comet claiming the airspace! Touch a central tower and eat a burst of cannon fire!',
      'Clean air-to-ground handoff! Hold the firing lanes, Hilda—I am slicing under the clouds into their rear!',
      'Every Com Tower adds 10% firepower army-wide. Lock down the center while Celine tears up their flank.'
    ]
  },

  campaign_2_2: {
    chapterLabel: 'Act II · Soot and White Feather',
    objectiveText: 'Field both CO Rigs, unleash Dual Strike, and capture HQ (14, 2) within 12 days',
    bonusStamp: {
      title: 'Twin Resonance',
      description: 'Activate Dual Strike at least once during the battle'
    },
    intro: [
      'Three pipe walls and overlapping kill zones calibrated to the pocket watch. Do try not to stumble during your curtain call, rough guests of Crimson Forge.',
      'Stuff your pocket watch! My hydraulics are freshly oiled—three iron walls will not last one swing! Quit squabbling, Dolly, rev that drill!',
      'Whirrr—caramel pudding sealed tight in the cooler! Hold the front, Big Bro, while my brass drill turns their pipe seams into Swiss cheese!',
      'Enthusiasm holds zero variable weight against armor gauge. Lethal convergence is locked across all three defensive overlaps.',
      'All three weak seams are ringed in red on the sand table. Captains, both ordnance and pudding budgets are approved—advance in sequence.',
      'Hah! Even the Secretary signed off on dessert! No holding back, sis—all units forward, blast these walls wide open!'
    ],
    outro: [
      'Click-clack! All three iron walls crumbled to gravel! Big Bro, when our treads locked in and surged together—crisper than burnt caramel!',
      'Now that felt good! Ain’t a gate on earth a drill cannot crack—wait, Ariel, why is that telegraph on your cuff beeping nonstop?',
      'Trouble... while we stormed this gate, Zero slipped an Old-Silicon Behemoth Tank straight onto the Allied Frontline Causeway under cover of night!',
      'What?! The forward hub gate is practically empty and our main force is still marching back from the east—that monster will flatten camp!',
      '(...You really aimed straight for the unguarded hub gate after all, Zero.) Stay right behind me, everyone—I am going ahead to hold the line.'
    ],
    hints: [
      'Each fortress wall hides a weak Pipe Seam at (7, 2), (7, 5), and (7, 8). Trade fire steadily to build 6★ SCOP gauges for both Blaze and Dolly.',
      'Sortie my Crimson Baron on Day 3, then Dolly’s Sky-Drill Spiral on Day 5! With both rigs deployed and gauges full, hit Dual Strike for back-to-back devastation!'
    ],
    battleQuips: [
      'Crimson Baron roaring out! Watch my six, Dolly—let us hammer this fortress wall to splinters!',
      'Sky-Drill Spiral at max RPM! Whirrr—no seam is too thick to crack open to daylight!',
      'Big Bro’s fist cracked the wall—brass drill diving right through the gap!',
      'Both rig gauges are nearly full! Line up the formation and slam Dual Strike in one sweep!'
    ]
  },

  campaign_2_3: {
    chapterLabel: 'Act II · Soot and White Feather',
    objectiveText: 'Counter the Behemoth Tank, break Zero’s line, and capture HQ (17, 2) within 15 days',
    bonusStamp: {
      title: 'Unbroken Feather',
      description: 'Win without losing any allied CO Rig'
    },
    intro: [
      'The Allied Causeway lies within Behemoth firing range. Commanders absent, supplies depleted—victory probability under one percent. Cease futile expenditure.',
      'Tch! That hunk of iron outweighs ten heavy tanks combined! Everyone else is still rushing back from the east... Ariel, got any last ace in that ledger?',
      '...We do not need to wait on reinforcements, Captain Blaze. Gaps an abacus cannot balance must sometimes be filled by the one standing at the map table.',
      'Snap—crimson binder closed. Back of the hangar, dusty for three years... pull the tarp off the White Feather Herald.',
      'Wait—WHAT?! You have a CO Rig?! No wonder Old Man Noah kept squinting at you—you are the legendary Foldout Tactician, White Feather?!',
      '...White Feather. Three years ago you sealed your hatch and hid behind paperwork—yet now you oppose me again with uncontrollable variance?',
      'Never reduce their courage to standard deviation, Zero. Rockets and gunships, on my mark—today, I lead the breakthrough myself!'
    ],
    outro: [
      '...The Behemoth breached head-on! Silicon buffers overflowing with anomalous spikes... can their resolve truly not be modeled?',
      'Wake up, Zero. The moment you pared human lives down to decimal points, your equation had already lost.',
      '...An intriguing residual error. Very well—initiating final Rail Behemoth Protocol. Let us see how far you march against absolute tonnage.',
      'Hah! First time seeing a crack in that ice-block face—damn, that feels good! Wait... why are the rails under our boots shaking?!',
      'The binder is packed away for good, Captain Blaze. Signal every ally from all four nations to rally at the Eastern Rail Terminus—nobody sits out the final battle.'
    ],
    hints: [
      'Zero leads a 25,000G Behemoth Tank at (12, 5). Capture Airport (4, 2) for Gunships first, then chip it down from range with Rocket Batteries and air strikes.',
      'My rig resupplies adjacent allies for free each turn and guarantees +5 luck. Zero suppresses normal luck, but my COP and SCOP break right through!'
    ],
    battleQuips: [
      'White Feather Herald rolling out! File the formulas in the back—everyone, break their line with me!',
      'Haha! If the Foldout Tactician is charging in, Crimson Baron is welding the front line shut!',
      'You point, I smash! White Feather and Crimson Fist—tighter than a hot rivet!',
      'Do not trade light armor head-on with the Behemoth—strip its escorts first with rockets and gunships.'
    ]
  },

  campaign_2_4: {
    chapterLabel: 'Act II · Soot and White Feather',
    objectiveText: 'Destroy the Rail Behemoth Thunderer’s turret car before it rams the West Terminus (2, 5)',
    bonusStamp: {
      title: 'Full Disassembly',
      description: 'Destroy all three railcars of the Thunderer'
    },
    intro: [
      'Allow me to straighten my hat—rolling into the spotlight for our grand finale is the triple-car Rail Behemoth, Thunderer! Take your seats for the show!',
      'Oh my, the boiler firebox is roaring hot! Hold tight, dears—once that rear cannon warms up, we are rolling straight into the station!',
      'Look at that three-car iron beast barreling toward our doorstep! Dolly is waiting with her wrench at the west end—do not let it reach the terminus!',
      '...Batteries anchored on the slope. Robin is perched in the pines counting rail rivets; call the car number, and every shell lands true.',
      'Northern airport is mine! Old Man Noah’s storm clouds shield the approach—Azure Falcon squad diving straight onto the locomotive roof!',
      'Tuck Seven’s ten IOUs under the hot cocoa mug for now! All ordnance is on my house today—pour full salvos into that train!',
      'Nine hangars across four nations, linked on a single channel. Everyone, the Thunderer is right on those rails—hold nothing back and press the line!'
    ],
    outro: [
      'Oh dear me, those little ones really stripped our turret and boiler down to loose bolts! Grab your scarf, Baron—back to the spare engine and east we go!',
      'Thunderer derailed at last—still, a dignified curtain call. Next time beneath Smokestack Tower, permit me to brew fresh tea for your arrival.',
      'Thunderer wreckage telemetry archived. If logistics and morale variance can push this far... I will verify the next solution at Smokestack Tower.',
      'Haha! That iron train monster is finally out of steam! Dolly’s pudding, Robin’s pinecone biscuits, Noah’s tea, and citrus soda—set the whole table tonight!',
      'Raise your cups, everyone—this victory is ours. ...Still, black smoke keeps rising from Smokestack Tower to the east. Come dawn, we march again.'
    ],
    hints: [
      'From Day 2, Thunderer rolls 2 hexes west each turn (shoving or crushing anything on the track); if its engine hits Terminus (2, 5), we lose. Seize Airport (6, 2) for Gunships first.',
      'Three ways to stop a train: 1) Smash the Armored Engine to halt its advance; 2) Wreck the Steam Boiler to kill adjacent repairs and slow cannon fire from 2 days to 3; 3) Blow up the Turret Car to win outright!'
    ],
    battleQuips: [
      'Crimson Baron tearing out of the bay! Forge those rails as thick as you want—my fist bends them today!',
      'White Feather Herald on point! All four nations’ supply lines are live—halt the Thunderer!',
      'Clean opening up front! I am taking the tempo—all units focus fire on the rail cannon!',
      'My word—they actually riveted the Thunderer’s locomotive dead in its tracks?!',
      'Oh goodness, my poor steam boiler is hissing wide open! Now the main gun reloads a beat slower!',
      'Thunderer is closing on the West Terminus! Stay clear of red blast rings and pound the engine and turret!'
    ]
  }
};
