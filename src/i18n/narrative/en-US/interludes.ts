import type { LocalizedInterludeSpec } from '../types';

export const EN_US_INTERLUDES: Readonly<Record<string, LocalizedInterludeSpec>> = {
  interlude_0: {
    title: 'Reporting for Duty',
    locationLabel: 'Allied Command Tent · Eastern Outpost',
    timeLabel: 'New Era Autumn · 06:10',
    beats: [
      {
        kind: 'narration',
        text: 'A thin crust of morning frost still clings to the paper edges. Your field-staff commission from Allied Command bears a fresh wax seal; outside the Eastern Outpost command tent, the warm scent of black tea slips through the canvas flap.'
      },
      {
        kind: 'line',
        text: 'Do come in. To the left of the curtain is the Compendium of Eastern Outpost Regulations; to the right sits a cup of Darjeeling currently holding at sixty-eight degrees. I am Ariel, Field Secretary. Welcome to your posting, Staff Officer.'
      },
      {
        kind: 'line',
        text: 'The sign-in packet runs three pages. For the record, Darjeeling turns astringent once it cools, while reading the regulations too slowly makes one late for morning drill... I shall leave the order of operations to you.'
      },
      {
        kind: 'choice',
        choice: {
          prompt:
            'A three-page sign-in packet rests on the left; a steaming cup of black tea waits on the right. Which do you reach for first?',
          options: {
            tea: {
              label: 'Lift the hot tea to warm your throat first',
              reply: [
                'A discerning choice. Tucked beneath the saucer is a pencil-marked summary of the essentials—more than enough to spare you the first two pages while you sip.'
              ]
            },
            briefing: {
              label: 'Dutifully pick up the five-page briefing and fountain pen',
              reply: [
                '...What a touchingly conscientious new officer. I will set your tea beside the brass brazier to stay warm. The fountain pen is freshly inked—please, go right ahead.'
              ]
            }
          }
        }
      },
      {
        kind: 'line',
        text: 'BAM! Ha! Has the new staff officer rolled in yet?! Word came down from HQ that they sent us a sharp brain who can memorize a whole tabletop manual—c’mon, lend a hand!'
      },
      {
        kind: 'line',
        text: 'Captain Blaze, kindly refrain from tapping the Staff Officer’s shoulder with a rolled-up Field Supply Handbook. That volume was only hot-glued into its binding yesterday.'
      },
      {
        kind: 'line',
        text: 'Wait—that’s the supply handbook?! I thought somebody folded a spare swagger stick! Look, anything past five pages puts me straight to sleep anyway—might as well swat mosquitoes with it!'
      },
      {
        kind: 'line',
        text: 'There are no mosquitoes in the Eastern Marches in October. However, there is half a dry leaf caught on your left pauldron—and Miss Dolly just radioed to ask whether you stuffed her newly borrowed wrench into a tank turret again.'
      },
      {
        kind: 'line',
        text: 'What?! I left that thing right on top of the toolbox yesterday—hang on, where’s that racket of steam whistles coming from?!'
      },
      {
        kind: 'narration',
        text: 'Right on cue, three red signal flares burst over the eastern iron bridge. Ariel clicks her pocket watch shut without blinking, while Blaze snatches his iron hammer and bolts through the tent flap. Your first practical lesson begins before breakfast.'
      }
    ]
  },

  interlude_1: {
    title: 'Old-Silicon Strip',
    locationLabel: 'Crimson Forge Repair Bay · Night Berth',
    timeLabel: 'Post 0-1 · Late Night',
    beats: [
      {
        kind: 'narration',
        text: 'Gunsmoke from the eastern bridge still lingers in the night air, mingling inside the repair bay with rosin flux and the toasted crust of fresh oatcakes.'
      },
      {
        kind: 'line',
        text: 'Clank-clank... locked tight! You held that bridgehead like a pro today—guess a staff officer who can sit through five pages of regulations really does earn their keep.'
      },
      {
        kind: 'prop',
        caption:
          'A scorched sliver pried from a dropped enemy lockbox: pre-Static Cataclysm Old-Silicon packaging from thirty years ago, its snapped edge still faintly warm.'
      },
      {
        kind: 'line',
        text: 'The trace etching on this Old-Silicon strip predates standard civilian lines by a full generation... Let us seal it in a tin-foil pouch and archive it separately.'
      },
      {
        kind: 'line',
        text: 'Doesn’t staring at a little scrap of metal make your eyes cross? Grab a hot oatcake while it’s still crisp—save the brainwork for morning.'
      },
      {
        kind: 'line',
        text: 'Bzzt—Big Bro! All three trenches in Redrock Gorge are dug clean through! My freshly honed brass drill bit is humming like a dream!'
      },
      {
        kind: 'line',
        text: 'And fair warning! Anybody caught sneaking spoonfuls out of the chilled caramel pudding at the back of the supply crate gets a drill bit tapped straight onto their helmet at dawn!'
      },
      {
        kind: 'line',
        text: 'Hey! Who’s after your half-melted sugar slop anyway?! These iron mitts couldn’t even fit inside the jar!'
      },
      {
        kind: 'line',
        text: 'I have wrapped the remaining oatcakes in wax paper for you both. We should set out for Redrock Gorge before first light—any later, and that pudding truly will melt.'
      }
    ]
  },

  interlude_2: {
    title: 'The Fox Over the Wall',
    locationLabel: 'Redrock Gorge · Trench Sentry Post',
    timeLabel: 'Post 0-2 · Daybreak',
    beats: [
      {
        kind: 'narration',
        text: 'By the sixth dawn in Redrock Gorge, pale rime coats the sandbag parapet, and a tangle of light tire tracks trails away from the canyon mouth.'
      },
      {
        kind: 'line',
        text: 'Phew—finally a breather! Today I’m polishing off that whole jar of caramel pudding I hid at the bottom of my toolbox... Huh?!'
      },
      {
        kind: 'line',
        text: 'Why is my pudding half gone?! Big Bro! Confess right now—did you scoop it out in the middle of the night with a giant wrench?!'
      },
      {
        kind: 'line',
        text: 'I’m being framed! I just finished pinning a track link—how’m I supposed to dip grease-black hands into your tiny glass jar?!'
      },
      {
        kind: 'line',
        text: 'Sorry, sorry! Night watch had my ears rattling from the cold, so I borrowed half a cup of dessert to thaw out. Killer caramelized crust on top, by the way!'
      },
      {
        kind: 'line',
        text: 'Clack-clack! Where did this green-hooded little fox drop from—crawling through the vent shaft to raid my strategic reserves?!'
      },
      {
        kind: 'line',
        text: 'Hold it right there! Think you can breeze off with a wooden spoon?! Dolly, hand me your number-eight wrench so I can chuck it after ’em!'
      },
      {
        kind: 'line',
        text: 'Easy with the hardware, big tin can. Fresh scout report from Vanguard Crossing: enemy artillery is hunkered behind their infantry, just waiting for you to ram headfirst into the wall.'
      },
      {
        kind: 'narration',
        text: 'Dolly stays behind grumbling as she wraps up the gorge earthworks, while Blaze, Ariel, and you march north toward Vanguard Crossing in the morning breeze with this cheeky, sharp-eyed fox leading the way.'
      }
    ]
  },

  interlude_3: {
    title: 'Northbound Train',
    locationLabel: 'Thousandfold Inter-District Supply Train · Car',
    timeLabel: 'Post 0-3 · Afternoon',
    beats: [
      {
        kind: 'narration',
        text: 'The kerosene supply train clatters steadily northward. Brick walls thin out beyond the windows as damp, evergreen pinewoods roll right down to the rails.'
      },
      {
        kind: 'line',
        text: 'Welcome to Gale-Fox Camouflage 101! If you don’t jam pine boughs all over that loud red paint job, you’ll march into the woods looking like a giant walking tomato!'
      },
      {
        kind: 'line',
        text: 'ACHOO! Quit shoving wet pine needles down my collar! The mess-car cook already nearly hauled me off as a walking kindling stove to boil kettle water!'
      },
      {
        kind: 'line',
        text: 'The draft is strong between cars—please latch your toolboxes properly. Incidentally, a vanguard courier from the Verdant Watch has just delivered a brief note.'
      },
      {
        kind: 'narration',
        text: 'Inside the pale celadon envelope lies a pressed pine needle and a single spare line of neat handwriting: "...Static in the forest wind. North gate is open. Bring pastries; no shouting. —Silence"'
      },
      {
        kind: 'line',
        text: 'Ever since her eye injury, Big Sis Hilda reads the wind by ear. She can count shell impacts sharper than an abacus—can’t stand loudmouths yelling next to her, though.'
      },
      {
        kind: 'line',
        text: 'Got it, I’ll keep my voice down once we’re under the trees... Wait a sec. What’s that sharp reek of black coal smoke creeping through the window sash?'
      },
      {
        kind: 'line',
        text: 'The wind is blowing straight from the Verdant Boundary Stone. It appears a Soot Syndicate advance party slipped into the pines half a step ahead of the Coalition.'
      },
      {
        kind: 'narration',
        text: 'The steam whistle lets out a low, mournful sigh as the train brakes into the edge of the emerald timberline, where thick canopy fog is already closing in.'
      }
    ]
  },

  interlude_4: {
    title: 'Campfire and Calling Card',
    locationLabel: 'Verdant Forest Clearing · Beside the Campfire',
    timeLabel: 'Post 1-1 · Dusk',
    beats: [
      {
        kind: 'narration',
        text: 'Once the pale mist lifts from the clearing, a pine-resin campfire crackles to life, filling the glade with the nutty warmth of sweet pine-cone biscuits baking on an iron griddle.'
      },
      {
        kind: 'line',
        text: 'Unbelievable. That top-hatted showboat dumps a blanket of black soot everywhere, then bows to the treetops before bolting—what kind of manners is that?'
      },
      {
        kind: 'prop',
        caption:
          'A gold-embossed black card left dangling from a bough by the boundary stone: "To our esteemed friends of Crimson Forge and Verdant Watch: A curtain call is never the finale. A modest gift awaits your arrival at the Azure bay. —Baron Cinder"'
      },
      {
        kind: 'line',
        text: 'Ahem! "Behold, ladies and gentlemen, beneath the spotlight—the next act already strikes up along the bay!" Well? Pretty dead-on for the drama-king, right?'
      },
      {
        kind: 'line',
        text: '...Half a semitone too high, yet surprisingly close.'
      },
      {
        kind: 'line',
        text: '...Hush. Listen. Rain striking corrugated iron to the south—fast, sharp, sour on the breeze. That’s Azure Skyport.'
      },
      {
        kind: 'line',
        text: 'What?! Our old Azure neighbors are taking fire in acid rain?! Pack those biscuits in our pockets—we’re marching through the night to bail ’em out!'
      },
      {
        kind: 'line',
        text: 'I’ll stuff two extra pouches with pine-cone biscuits! Take the ridge shortcut through the pines and we’ll spot the silver-blue harbor lighthouse before dawn!'
      },
      {
        kind: 'narration',
        text: 'Boots stamp out the embers as the party breaks camp at once, hurrying toward the storm-veiled Azure fjord by the scent of salt wind and distant thunder.'
      }
    ]
  },

  interlude_5: {
    title: 'Tea in the Control Tower',
    locationLabel: 'Azure Coast Cloudwatch Tower',
    timeLabel: 'Post 1-2 · Drizzling Afternoon',
    beats: [
      {
        kind: 'narration',
        text: 'Even after the acid rain eases, the cliffside control tower gleams with damp mist. Old Man Noah brews tea over a small red-clay brazier while Celine leans against the iron rail, fretfully polishing a fresh scratch on the blue paint of her Azure Falcon’s tail fin.'
      },
      {
        kind: 'line',
        text: 'You tell me who’s right here, Old Man! If you hadn’t shoved the cloud ceiling down half a notch on purpose, my clean loop-de-loop never would’ve clipped that flak-tower antenna!'
      },
      {
        kind: 'line',
        text: 'Hmph, ungrateful firecracker. If I hadn’t dropped the cloud deck to mask your silhouette, those flak batteries would’ve strung you up like a kite—ease off the citrus soda, your voice is starting to squeak.'
      },
      {
        kind: 'line',
        text: 'In truth, the two of you synchronized within half a second. By the way, Master Noah—the altitude-to-pressure ratio penciled in the lower-right corner of your hand-drawn sea chart... did you misplace a decimal point?'
      },
      {
        kind: 'line',
        text: 'Oh? Even the secretary knows an old sea-dog’s tide-rule math? Whenever southern acid rain hits this bay, drag coefficients play by a whole different tune than sunny skies.'
      },
      {
        kind: 'line',
        text: 'Under legacy coastal barometric tables, every ten-percent rise in rain density requires multiplying ballistic drop and airspeed by a 0.37 correction factor. Applying a clear-weather table leaves the southwest pipe-wall wind shear off by three and a half hexes.'
      },
      {
        kind: 'line',
        text: '...Zero point three seven? Young lady, that’s a live-fire rule of thumb old frontline battery chiefs risked their necks to measure in wind tunnels ten years back. Barely a civilian manual alive still dares print it.'
      },
      {
        kind: 'line',
        text: '...You flatter me, Master Noah. I merely transcribed a damaged page while cataloging old Logistics Bureau almanacs the year before last. Please, enjoy your tea.'
      },
      {
        kind: 'narration',
        text: 'Noah accepts the steaming cup and studies Ariel quietly through the curling vapor for two heartbeats. He asks nothing further, only taking a slow sip: "Fine tea—just brewed a shade too proper."'
      },
      {
        kind: 'line',
        text: 'Hey! Are you two done trading tea riddles?! The tower telegraph’s been hammering nonstop—Miss Claudia from the Amber Guild down south just sent an urgent express stamped in gold lacquer!'
      },
      {
        kind: 'narration',
        text: 'Inside sit two lines of flourishing script crisp as a ledger balance: "The Soot Syndicate has welded unauthorized brass pipe walls across three tariff canals. Demolition munitions and expedition expenses reimbursed in full—come sign at once. —Golden Gear."'
      }
    ]
  },

  interlude_6: {
    title: 'Ledgers and Dice',
    locationLabel: 'Amber Canal Teahouse · Upstairs Counting Room',
    timeLabel: 'Post 1-3 · Early Evening',
    beats: [
      {
        kind: 'narration',
        text: 'Brass welding smoke has barely drifted off the canals before stained-glass lanterns glow inside the Amber teahouse, where crimson-bound deficit ledgers tower at the corner of a rosewood desk.'
      },
      {
        kind: 'line',
        text: 'Wall-breaching shells and canal dredging come to four thousand eight hundred twenty G. Well done, everyone—I shall enter double liquidated damages onto the Soot Syndicate’s tab down to the last coin.'
      },
      {
        kind: 'prop',
        caption:
          'A dog-eared stack of slips tossed onto the desk as Seven shoulders the door open. The topmost reads: "Last month’s shipyard overdraft: 6,000G. Payable in full seven days after victory."'
      },
      {
        kind: 'line',
        text: 'Come on, Milady, we just won a battle—put the abacus away! I saved the Coalition thirty percent in ammo out there; surely that earns a half-off discount on a few old IOUs?'
      },
      {
        kind: 'choice',
        choice: {
          prompt:
            'Claudia’s fingers tighten on her folding fan while Seven grins and rattles his bone dice. Whose side do you take?',
          options: {
            audit: {
              label: 'Take a red pen and help Claudia reconcile the books',
              reply: [
                'Now here is a staff officer with genuine sense. As a token of appreciation for your professional assistance, tonight’s dockyard budget shall deduct one crate of express shells from Mister Seven’s balance.'
              ]
            },
            dice: {
              label: 'Join Seven for a quick high-or-low wager',
              reply: [
                'Haha, knew the Staff Officer had an eye for action! Shame Milady’s folding fan raps knuckles half a beat faster than my dice roll—there goes my interest rate doubling again!'
              ]
            }
          }
        }
      },
      {
        kind: 'line',
        text: 'Before we settle accounts, please examine this glass vial. It holds a purple-sludge sample pulled from beneath the canal pipe wall—different odor from acid rain, and it is spreading toward the eastern bank.'
      },
      {
        kind: 'line',
        text: 'A mire choking our hovercraft lanes costs far more than a handful of overdue IOUs. We close the ledgers tonight—ready every vessel.'
      },
      {
        kind: 'line',
        text: 'Nothing I hate more at a table than dragging out a hand. Hover squadrons are topped off with fuel—let’s sweep that mud-pit den out of the eastern marsh tonight!'
      },
      {
        kind: 'line',
        text: 'For the record, Mister Seven, every drop of fuel burned on this sortie has already been posted to the public ledger under your full-tank allocation.'
      },
      {
        kind: 'narration',
        text: 'Lantern light ripples across the canal water as Amber Guild’s mismatched duo shut ledger and dice box alike, guiding the Allied fleet out into the mist-shrouded eastern bog.'
      }
    ]
  },

  interlude_7: {
    title: 'The Purple Scarf',
    locationLabel: 'Allied Command Pavilion · Supply Banquet',
    timeLabel: 'Post 1-4 · Night Feast',
    beats: [
      {
        kind: 'narration',
        text: 'On the evening the Amber waterways reopen, vanguard detachments from all four nations haul their field stoves under one grand pavilion. Iron cauldrons bubble merrily, crowding the long table with oatcakes, citrus soda, and pots of oolong tea.'
      },
      {
        kind: 'line',
        text: 'Haha! Nothing beats a big pot of stew and hot griddle cakes after a slog! Come on—first toast goes to the crew we pulled clean out of the eastern mire!'
      },
      {
        kind: 'line',
        text: 'Hands off my iced citrus soda, tin can! Drink that dry and I’ll have nothing to keep me sharp on tomorrow’s high-altitude patrol!'
      },
      {
        kind: 'line',
        text: 'Easy on the cold fizz, you youngsters. Night air’s got a bite to it—come ladle yourself half a bowl of hot broth over here to warm your bellies.'
      },
      {
        kind: 'line',
        text: 'Whoever cleared the bog takes first prize tonight—though judging by that stew pot, Captain Blaze has already claimed half the jackpot.'
      },
      {
        kind: 'prop',
        caption:
          'A brown-paper parcel tied with calico twine that Ariel collected from the relay post, carrying a crooked note: "For that red-haired little one who digs so neatly. Terrible damp out there—wrap up warm, dear. —Yours, Madam Cog"'
      },
      {
        kind: 'line',
        text: 'Everybody get back!! A package from the enemy’s workshop matron—what if there’s a timed fuse tucked inside?!'
      },
      {
        kind: 'line',
        text: 'Clack... I pried the wax paper open with my drill tip! No bombs—it’s a soft, warm purple wool scarf, plus a whole sack of honey walnut crisps!'
      },
      {
        kind: 'line',
        text: '...Tight stitching. Unhurried seams at every edge.'
      },
      {
        kind: 'line',
        text: 'Hand-knitted two-ply cashmere paired with charcoal-roasted walnuts. As a workshop matron’s craftsmanship goes, that easily fetches four figures... a pity she stands on the opposite side.'
      },
      {
        kind: 'line',
        text: 'Hehe, she even gave Dolly a shout-out for neat tunneling! Still, snacks aside, those three relay towers along the central line aren’t going to shut themselves off tomorrow.'
      },
      {
        kind: 'line',
        text: 'Let us clear the teacups and look at the central river-valley survey. Once we break through that sector, we will face the true mastermind behind the Soot Syndicate.'
      }
    ]
  },

  interlude_8: {
    title: 'Static',
    locationLabel: 'Allied Command Pavilion · Late-Night Sand-Table Room',
    timeLabel: 'Post 2-1 · Deep Night',
    beats: [
      {
        kind: 'narration',
        text: 'Late on the night the central relay towers are reclaimed, the crickets outside fall unusually still, and the oil-lamp flame quivers softly over the sand table.'
      },
      {
        kind: 'line',
        text: '..."Victory probability converges to 0.03 percent." Zero’s frigid dispatch cadence is still out there, after all.'
      },
      {
        kind: 'line',
        text: 'Tea turns bitter once it cools, miss. That voice runs colder than the top-hatted showman’s by a good stretch—don’t wind your own strings till they snap.'
      },
      {
        kind: 'line',
        text: '...Thank you, Master Noah. Hearing that familiar calculation static again simply caught me off guard for a moment.'
      },
      {
        kind: 'narration',
        text: 'Just beyond the tent flap, hushed yet irrepressibly excited bickering drifts in—Blaze and Dolly are crouching beside the charcoal brazier, sketching twin-assault arrows across the dirt with charred sticks.'
      },
      {
        kind: 'line',
        text: 'Listen to me! Tomorrow’s fortress breakthrough gets called the "Blazing Fist Boulder-Smasher"! Sounds like it’ll cave in three iron gates flat!'
      },
      {
        kind: 'line',
        text: 'Way too corny! "Heaven-Piercing Mega-Drill Hammer" has real punch! One big bzzzt-clack and we punch straight through!'
      },
      {
        kind: 'line',
        text: '...Ahem. I have duly noted both captains’ enthusiasm for naming rights. Might we compromise on "Dual Strike"?'
      },
      {
        kind: 'line',
        text: '"Dual Strike"?! Whoa—sounds like two engines roaring off the line at once! Big Bro, I’m going with Secretary Ariel on this one!'
      }
    ]
  },

  interlude_9: {
    title: 'Urgent Dispatch',
    locationLabel: 'Thousandfold Inter-District Supply Train · Lead Car',
    timeLabel: 'Post 2-2 · Before Dawn',
    beats: [
      {
        kind: 'narration',
        text: 'Fresh from punching through the Eastern Bastion line, the vanguard doubles back aboard the express supply train, rail joints hammering in rapid succession at full throttle.'
      },
      {
        kind: 'line',
        text: 'The whole main force is bottlenecked on the eastern siding! If that steel monstrosity stomps across the Frontline Causeway, every supply camp behind us is toast!'
      },
      {
        kind: 'line',
        text: 'I have cross-checked every deployment wire page by page. The only units able to reach the main hub gates before sunrise are the frontline infantry platoons already on station.'
      },
      {
        kind: 'line',
        text: 'What?! You mean there isn’t even one spare mothballed tank tucked in the back corner of the repair bay we can scrape together?!'
      },
      {
        kind: 'line',
        text: 'Have the vanguard infantry absorb the opening shock. As for reinforcement hardware... I will go into the hangar ahead of schedule and conduct an inventory myself.'
      },
      {
        kind: 'line',
        text: 'Ariel, that ice-calm look you’ve got on today... you almost sound like a grizzled old veteran who’s carried a rifle before.'
      },
      {
        kind: 'prop',
        caption:
          'A split second before the train halts, Ariel rises and silently presses an old brass key—trailing half a faded white cloth ribbon that slipped from her coat lining—back into her clenched palm.'
      },
      {
        kind: 'narration',
        text: 'The carriage door slides wide with a clang. Out in the dawn mist, the red warning lamps along Frontline Causeway pulse furiously.'
      }
    ]
  },

  interlude_10: {
    title: 'After the White Feather',
    locationLabel: 'Crimson Forge Assembly Hangar · Allied Staging Apron',
    timeLabel: 'Post 2-3 · Eve of the Final Battle',
    beats: [
      {
        kind: 'narration',
        text: 'Floodlights wash the white-painted hangar apron in warm glare. Scorch marks still streak the hull of the White Feather Courier, now hemmed in by chattering comrades from all four nations before its engine has even cooled.'
      },
      {
        kind: 'line',
        text: 'Hmph! Ariel, you write me up just for rolling a manual into a tube, meanwhile you’ve been sitting on a legendary ace’s crest for three whole years! Three pots of hot black tea won’t settle this tab!'
      },
      {
        kind: 'line',
        text: '...The discourtesy was entirely mine, Captain Blaze. A cauldron of honey black tea is steeping on the hangar stove right now—with double oatcakes on the side by way of formal apology.'
      },
      {
        kind: 'line',
        text: 'Oh no you don’t—tea isn’t getting you off the hook! Once we smash that filthy eastern railway, your little rig owes me a proper hundred-meter drag race down the runway—and no fuel-saver tricks!'
      },
      {
        kind: 'line',
        text: 'Haha, I knew that signature from the old maneuver logs looked familiar! Truth be told, I quietly staked ten chips on you rolling out sooner or later—collected double tonight!'
      },
      {
        kind: 'line',
        text: 'Oh? Ten chips, was it? Oil depreciation from White Feather’s return sortie, white touch-up lacquer, and Mister Seven’s newly confessed undeclared wagers—all entered under Coalition accounts receivable.'
      },
      {
        kind: 'line',
        text: 'Hehe, no wonder the White Feather Courier never gathered much dust back in that corner—I caught somebody sneaking in past midnight to wipe down its tarp twice!'
      },
      {
        kind: 'line',
        text: '...I should have guessed sooner. Anyone who has walked through the winds of Thousandfold carries a different stride—weight on the heel, steady under shellfire. Your footsteps never sounded like a desk clerk’s.'
      },
      {
        kind: 'line',
        text: 'Heh—didn’t I tell you she looked familiar? Only you and that cold slab of silicon could recite the 0.37 wind-drift rule word for word. Three years of hiding under that pack was plenty long enough.'
      },
      {
        kind: 'line',
        text: 'Clack-clack! Who cares what titles anybody went by back then?! Right now we’ve got an iron fist, a drill, a comet, a thundercloud, an abacus, loaded dice, a brass horn, a fox, AND the White Feather—if the sky falls, we’ll bore a hole straight through it!'
      },
      {
        kind: 'line',
        text: '...Thank you all—for trusting me with both the rear guard and the vanguard. Zero has surely welded that stubborn three-year-old equation into his rail behemoth. This time, let us rewrite its final line together.'
      },
      {
        kind: 'line',
        text: 'Enough speeches! Staff Officer, everybody—check every last rivet before sunrise! See you at the Eastern Terminus, and nobody dares fall behind!'
      },
      {
        kind: 'narration',
        text: 'Steam from the copper kettle uncurls through the searchlight beams. The ring of hammers against armor plate echoes until the horizon pales, and the Coalition banners rise side by side across a single folded page at last.'
      }
    ]
  },

  interlude_epilogue: {
    title: 'Cheers',
    locationLabel: 'Allied Command Pavilion · Victory Banquet Table',
    timeLabel: 'Post 2-4 · Late Night',
    beats: [
      {
        kind: 'narration',
        text: 'The dust has settled along the eastern railway, and banners of all four nations hang side by side from the pavilion ridgepole. The long table groans beneath toasted oatcakes, caramel pudding, citrus soda, pine-cone biscuits, and a pot of aged oolong.'
      },
      {
        kind: 'line',
        text: 'Ladies and gents, I hereby declare a one-day amnesty on all IOUs! After pulling off a haul like that, anybody still staring at a ledger is committing a crime against good drink!'
      },
      {
        kind: 'line',
        text: 'Until midnight only, Mister Seven. The moment tomorrow’s sun rises, interest on your seventeen slips resumes compounding on schedule.'
      },
      {
        kind: 'line',
        text: 'Clack! Forget interest! Robin, get over here—I saved you a huge spoonful of caramel pudding. Let’s clink spoons!'
      },
      {
        kind: 'line',
        text: 'All right! Hey, big tin can, quit hoarding the oatcakes and raise a mug over here—whoa, your laugh’s about to shake the straw clean off the tent roof!'
      },
      {
        kind: 'line',
        text: 'Hahaha! We won—about time I got to laugh at full volume! Even if Hilda whacks my helmet with a teapot tonight, I’m not ducking!'
      },
      {
        kind: 'line',
        text: '...Not tonight. Now that the rails have fallen quiet, the mountain breeze carries nothing but clean pine needles.'
      },
      {
        kind: 'line',
        text: 'All right, finish this round and turn in early, you lot. Celine, you’re flying routine cloud-layer patrol along the eastern coast with me at first light.'
      },
      {
        kind: 'line',
        text: 'Copy that, Old Man! Don’t expect me to throttle back at high altitude tomorrow—hey, Ariel, it’s chilly out there. Where’re you heading with the teapot?'
      },
      {
        kind: 'line',
        text: 'I noticed you keeping watch alone outside the tent, so I brought one last warm cup of black tea, Staff Officer. Tonight’s breeze... feels remarkably gentle, does it not?'
      },
      {
        kind: 'narration',
        text: 'Side by side, the two of you gaze toward the eastern horizon. Far in the distance, the silhouette of the Soot Syndicate’s Chimney Spire still looms behind a dull crimson glow and a slender plume of black smoke—End of Volume I: Soot & White Feather.'
      }
    ]
  }
};
