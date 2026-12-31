import type { CoId } from '../core/types';
import type { LocaleId } from '../i18n';

export type CoBattleLineCategory =
  | 'attack'
  | 'attackHeavy'
  | 'hurtLight'
  | 'hurtHeavy'
  | 'counterCallout'
  | 'aftermathWin';

interface LocalizedLine {
  readonly zh: string;
  readonly en: string;
}

type CoBattleLinePack = Readonly<Record<CoBattleLineCategory, readonly [LocalizedLine, LocalizedLine]>>;

/**
 * 12 位 CO 专属大画面战斗台词库（中英双语，严格贴合各角色口癖与世界观；
 * 遵循反剧透原则与「小家伙 / little one」仅归 cog 专属纪律）。
 */
export const CO_BATTLE_LINES: Readonly<Record<CoId, CoBattleLinePack>> = {
  blaze: {
    attack: [
      { zh: '全炮门开火！把防线给我撕开！', en: 'All cannons fire! Tear that line open!' },
      { zh: '别眨眼——正前方突击开始！', en: "Don't blink—full frontal assault!" }
    ],
    attackHeavy: [
      { zh: '火力全开！接下这记红莲重击！', en: 'Full firepower! Take this crimson blast!' },
      { zh: '漂亮！一口气把对面轰个稀巴烂！', en: 'Yeah! Blow them right off the page!' }
    ],
    hurtLight: [
      { zh: '切，就这点蹭伤，连漆皮都没掉！', en: 'Tch, barely scratched the paint!' },
      { zh: '这种挠痒痒的火力可拦不住我！', en: "That tickle won't stop my charge!" }
    ],
    hurtHeavy: [
      { zh: '唔……好重的一炮！全员稳住阵型！', en: 'Ngh—heavy hit! Hold the formation!' },
      { zh: '可恶，被打中要害了……但这页还没翻篇！', en: "Damn, right in the armor... we're not done!" }
    ],
    counterCallout: [
      { zh: '想白打？吃我一记回马炮！', en: 'Think that was free? Eat counterfire!' },
      { zh: '还没倒下呢——全员立刻反击！', en: 'Still standing—return fire right now!' }
    ],
    aftermathWin: [
      { zh: '哈哈！这才是绯红前锋的气势！', en: "Ha! That's the Crimson Vanguard spirit!" },
      { zh: '阵地拿下，下一格也交给我！', en: 'Target crushed—point me at the next hex!' }
    ]
  },
  dolly: {
    attack: [
      { zh: '盾阵前推，稳稳压制目标！', en: 'Shield wall forward—suppress the target!' },
      { zh: '按操典瞄准，掩护友军推进！', en: 'By the manual—cover the advance!' }
    ],
    attackHeavy: [
      { zh: '铁壁反推！尝尝重甲的份量！', en: 'Iron bastion push! Feel the weight of armor!' },
      { zh: '护甲就位，一举突破防线！', en: 'Plates locked—punch straight through!' }
    ],
    hurtLight: [
      { zh: '装甲完好！这点冲击完全吃得住！', en: 'Armor holds! We can shrug that off!' },
      { zh: '正合我意，尽管把炮火往我这儿引！', en: 'Good—keep aiming all that fire at me!' }
    ],
    hurtHeavy: [
      { zh: '嘶……护盾吃紧了，后排注意掩护！', en: 'Gah... shields strained—watch the flank!' },
      { zh: '损失不小……快把伤员撤到掩体后！', en: 'Tough hit... get the damaged units to cover!' }
    ],
    counterCallout: [
      { zh: '站稳脚跟！按既定诸元还击！', en: 'Plant your feet! Return fire on mark!' },
      { zh: '撞上铁板了吧——反击齐射！', en: 'Hit a brick wall, did you? Counter-volley!' }
    ],
    aftermathWin: [
      { zh: '阵型零破绽，推进一切顺利！', en: 'Formation intact—advance right on schedule!' },
      { zh: '守得住，也打得穿！干得漂亮！', en: 'Hold the line, break their line—well done!' }
    ]
  },
  celine: {
    attack: [
      { zh: '航线净空，俯冲锁定——开火！', en: 'Airspace clear, diving on lock—fire!' },
      { zh: '风向完美！从头顶给他们一点惊喜！', en: 'Wind is perfect! Surprise from above!' }
    ],
    attackHeavy: [
      { zh: '流星轨迹！一击贯穿敌阵！', en: 'Meteor vector! Pierce right through!' },
      { zh: '全速俯冲——让蔚蓝尾迹划破天空！', en: 'Full dive—let the azure contrails blaze!' }
    ],
    hurtLight: [
      { zh: '哼，擦着翼尖飞过去啦！', en: 'Heh, grazed right past the wingtip!' },
      { zh: '想打中我，瞄准镜还得再快半拍！', en: 'Need a faster sight to tag me!' }
    ],
    hurtHeavy: [
      { zh: '唔！机身剧烈颠簸……赶紧拉升！', en: 'Ugh! Heavy turbulence—pulling up!' },
      { zh: '右翼冒烟了……真是麻烦的防空网！', en: 'Smoke on the right wing... nasty flak!' }
    ],
    counterCallout: [
      { zh: '别小看空军的反咬——迎头反击！', en: "Don't underestimate our wings—fire back!" },
      { zh: '盘旋回身，把刚才那发还给你！', en: 'Banking around—returning that shot!' }
    ],
    aftermathWin: [
      { zh: '漂亮收尾！制空权稳稳到手！', en: 'Clean sweep! The skies belong to us!' },
      { zh: '风一吹过，战局就尘埃落定啦！', en: 'One pass on the wind, and it is over!' }
    ]
  },
  noah: {
    attack: [
      { zh: '风偏校准完毕。诸元锁定，发射。', en: 'Windage calibrated. Solution locked—fire.' },
      { zh: '计算无误，落点误差零点一。', en: 'Calculation verified. Impact on mark.' }
    ],
    attackHeavy: [
      { zh: '完美弹道——覆盖目标全坐标！', en: 'Optimal trajectory—saturate the hex!' },
      { zh: '几何学从不说谎。全弹命中。', en: 'Geometry never lies. Direct hit.' }
    ],
    hurtLight: [
      { zh: '损耗在预期误差内，继续执行。', en: 'Damage within tolerance. Proceeding.' },
      { zh: '轻微扰动，不影响下一轮校准。', en: 'Minor disruption. Calibration intact.' }
    ],
    hurtHeavy: [
      { zh: '警报……装甲偏折超标，需要重新测算。', en: 'Alert... armor breach exceeds projection.' },
      { zh: '比模型预估高出三成……失策了。', en: 'Thirty percent over estimate... miscalculated.' }
    ],
    counterCallout: [
      { zh: '反制窗口已开启——执行反击程序。', en: 'Counter window open—executing return fire.' },
      { zh: '坐标已反推完毕，回敬一轮齐射。', en: 'Origin triangulated. Returning volley.' }
    ],
    aftermathWin: [
      { zh: '结果与推演分毫不差。', en: 'Outcome matches simulation precisely.' },
      { zh: '高效、洁净的战术解。', en: 'An efficient, clean tactical solution.' }
    ]
  },
  claudia: {
    attack: [
      { zh: '账目核对无误——这笔弹药费很划算！', en: 'Ledger balanced—this ammo pays for itself!' },
      { zh: '资金换火力，准时发货，请查收！', en: 'Gold into firepower—delivery right on time!' }
    ],
    attackHeavy: [
      { zh: '高溢价清算！连本带利一并收回！', en: 'Premium liquidation! Principal plus interest!' },
      { zh: '双倍预算的威力，好好品尝吧！', en: 'Savor the taste of a double budget!' }
    ],
    hurtLight: [
      { zh: '这点维修费，小意思，记在杂项里。', en: 'Trivial repair cost—file it under petty cash.' },
      { zh: '哈哈，连保险起赔线都没够到！', en: "Ha, didn't even meet the deductible!" }
    ],
    hurtHeavy: [
      { zh: '哎呀！我的精工装备……这笔账贵死了！', en: 'Oh no! My custom gear... that is pricey!' },
      { zh: '账面大出血！快把损管预算拉满！', en: 'Heavy deficit! Max out the repair budget!' }
    ],
    counterCallout: [
      { zh: '砸坏东西可是要照价赔偿的——还击！', en: 'You break it, you pay for it—fire back!' },
      { zh: '立刻开出罚单！全队双倍奉还！', en: 'Issuing a fine—double counterfire!' }
    ],
    aftermathWin: [
      { zh: '收益率满分！真是一笔漂亮买卖！', en: 'Top return on investment! Lovely deal!' },
      { zh: '收工记账，战利品清点完毕！', en: 'Close the books—spoils accounted for!' }
    ]
  },
  seven: {
    attack: [
      { zh: '骰子离手——看咱们今天手气如何！', en: 'Dice are rolling—let us test our luck!' },
      { zh: '押上筹码，这把牌该我叫大了！', en: 'Chips on the table—my turn to raise!' }
    ],
    attackHeavy: [
      { zh: '豹子通杀！哈哈，这发正中红心！', en: 'Jackpot! Ha, straight through the bullseye!' },
      { zh: '好运拉满——直接掀翻对面牌桌！', en: 'Luck maxed out—flip their whole table!' }
    ],
    hurtLight: [
      { zh: '小亏不算输，牌局才刚热身呢！', en: 'Small ante—the game is just warming up!' },
      { zh: '哎哟，差一点就擦伤我的好运骰了！', en: 'Whoa, nearly nicked my lucky dice!' }
    ],
    hurtHeavy: [
      { zh: '哇啊……这把骰子怎么滚出个一点？！', en: 'Whoa... how did I roll snake eyes there?!' },
      { zh: '手气背透了！先护住剩下的筹码！', en: 'Brutal roll! Protect the remaining chips!' }
    ],
    counterCallout: [
      { zh: '别急着收筹码——加倍反押，开火！', en: "Don't scoop the pot yet—double down, fire!" },
      { zh: '轮到我翻底牌了！接好反击！', en: 'My turn to flip the hole card—counterfire!' }
    ],
    aftermathWin: [
      { zh: '通吃离场！今天财神爷站我这边！', en: 'Clean sweep! Fortune is smiling today!' },
      { zh: '胜负已分，承让承让！', en: 'Game, set, match—thanks for playing!' }
    ]
  },
  hilda: {
    attack: [
      { zh: '林荫借掩护——精准点射，开火！', en: 'Cover of the pines—precision volley, fire!' },
      { zh: '树影一动，箭已离弦。', en: 'Shadows stir, and the shot flies.' }
    ],
    attackHeavy: [
      { zh: '风过翠林，一击破敌要害！', en: 'Wind through the pines—strike the weak point!' },
      { zh: '瞄准破绽，干净利落地解决！', en: 'Found the gap—finish them cleanly!' }
    ],
    hurtLight: [
      { zh: '林间掩体挡下了大半冲击，无妨。', en: 'The canopy took the worst of it. Fine.' },
      { zh: '轻伤而已，呼吸别乱。', en: 'Only a graze. Keep your breathing steady.' }
    ],
    hurtHeavy: [
      { zh: '唔……暴露在火力网下了！快换位！', en: 'Ugh... caught in their crossfire! Reposition!' },
      { zh: '阵脚受损……必须守住这片林地！', en: 'Lines damaged... we must hold this grove!' }
    ],
    counterCallout: [
      { zh: '踏进翠林伏击圈了——反击齐射！', en: 'Stepped into our ambush—return fire!' },
      { zh: '别想全身而退！迎击！', en: "Don't let them walk away—counterattack!" }
    ],
    aftermathWin: [
      { zh: '林地寂静如初，威胁解除。', en: 'The woods grow quiet again. Threat cleared.' },
      { zh: '守望者的弓弦，从不虚发。', en: "A Warden's aim never misses its mark." }
    ]
  },
  robin: {
    attack: [
      { zh: '……风偏零点三，锁定。开火。', en: '...Wind drift zero-point-three. Locked. Fire.' },
      { zh: '目标进入射界。扣下扳机。', en: 'Target inside the envelope. Pulling trigger.' }
    ],
    attackHeavy: [
      { zh: '一发入魂……目标已失去威胁。', en: 'One clean shot... target neutralized.' },
      { zh: '死角贯穿。无处可逃。', en: 'Blind spot pierced. Nowhere to hide.' }
    ],
    hurtLight: [
      { zh: '……偏了一寸。还在掌控中。', en: '...Off by an inch. Still in control.' },
      { zh: '只是擦伤，继续保持静默。', en: 'Merely a graze. Maintain silence.' }
    ],
    hurtHeavy: [
      { zh: '啧……狙击位被摸清了！立刻转移！', en: 'Tch... perch compromised! Relocating!' },
      { zh: '唔……火力压制太密了！', en: 'Ngh... suppression is too dense!' }
    ],
    counterCallout: [
      { zh: '……看见你的火光了。回敬一枪。', en: '...Spotted your muzzle flash. Returning fire.' },
      { zh: '暴露位置是大忌——反击。', en: 'Giving away your spot is fatal—counter.' }
    ],
    aftermathWin: [
      { zh: '……目标清除。切换下一瞄准点。', en: '...Target eliminated. Acquiring next mark.' },
      { zh: '安静地结束，这样最好。', en: 'Quiet and decisive. Just as it should be.' }
    ]
  },
  ariel: {
    attack: [
      { zh: '按参谋部预案执行——火力支援，开火！', en: 'Per staff plan—fire support, engage!' },
      { zh: '阵型协同完毕，请看这一击！', en: 'Formation synced—watch this strike!' }
    ],
    attackHeavy: [
      { zh: '白羽指引！一鼓作气拿下突破口！', en: 'White feather lead! Break right through!' },
      { zh: '精准命中！这一页战报定会大放异彩！', en: 'Direct hit! This page will shine in the log!' }
    ],
    hurtLight: [
      { zh: '损管正常，大家稳住节奏别慌！', en: 'Damage nominal—stay calm and hold pace!' },
      { zh: '这点波折完全在预案之内。', en: 'Well within our contingency margin.' }
    ],
    hurtHeavy: [
      { zh: '呀！好猛烈的冲击……快确认编队安全！', en: 'Ah! Heavy impact... check squad status!' },
      { zh: '装甲告急！立刻重新调配掩护！', en: 'Armor critical! Reassigning cover now!' }
    ],
    counterCallout: [
      { zh: '绝不退让一步——全员协同反击！', en: 'Not one step back—coordinated counterfire!' },
      { zh: '捕捉到敌方破绽，立刻回击！', en: 'Opening detected—return fire immediately!' }
    ],
    aftermathWin: [
      { zh: '完美配合！继续保持这份默契！', en: 'Flawless teamwork! Keep this rhythm going!' },
      { zh: '战果已登记在册，干得太棒了！', en: 'Victory logged in the journal—splendid work!' }
    ]
  },
  cinder: {
    attack: [
      { zh: '蒸汽满压！把这群纸片兵碾碎！', en: 'Full steam pressure! Crush these paper troops!' },
      { zh: '听见铁锤砸落的声音了吗——开炮！', en: 'Hear the iron hammer drop—open fire!' }
    ],
    attackHeavy: [
      { zh: '滚滚黑烟遮天蔽日！全部烧成灰烬！', en: 'Black smoke blots the sky! Burn it to ash!' },
      { zh: '哈哈哈！这就是辛迪加的重炮真理！', en: 'Hahaha! Witness Syndicate heavy-iron truth!' }
    ],
    hurtLight: [
      { zh: '哼，拿小石子砸铁炉？可笑！', en: 'Hmph, throwing pebbles at an iron furnace?' },
      { zh: '就这点力道，连锅炉漆面都刮不花！', en: "Won't even scratch the boiler plating!" }
    ],
    hurtHeavy: [
      { zh: '什么？！这群家伙居然砸穿了重甲？！', en: 'What?! They punched through heavy armor?!' },
      { zh: '可恶！锅炉泄压了——给我顶住！', en: 'Curse it! Boiler pressure dropping—hold!' }
    ],
    counterCallout: [
      { zh: '敢碰我的铁甲？双倍火药轰回去！', en: 'Dare dent my iron? Double powder—fire back!' },
      { zh: '还没完呢！残存炮塔给我狠狠反击！', en: 'Not over yet! Surviving turrets, fire back!' }
    ],
    aftermathWin: [
      { zh: '哼，纸糊的防线不过如此！', en: 'Hmph, paper defenses crumble on cue!' },
      { zh: '铁蹄踏平前路，谁还敢挡？！', en: 'Iron treads flatten all—who dares stand?!' }
    ]
  },
  cog: {
    attack: [
      { zh: '咔哒、咔哒——上紧发条，开饭啰小家伙！', en: 'Click-clack—wind the spring, dinner time, little one!' },
      { zh: '齿轮咬合完毕，请尝尝工坊特制炮弹！', en: 'Gears meshed—taste a workshop special!' }
    ],
    attackHeavy: [
      { zh: '炉火拉满！整套发条一起敲下去啰！', en: 'Furnace to max! Drop the whole clockwork!' },
      { zh: '哎呀呀，这一下可够小家伙喝一壶的！', en: 'Oh my, that will keep the little one busy!' }
    ],
    hurtLight: [
      { zh: '哎呀，震松了两颗螺丝，大婶随手拧紧就行。', en: 'Oh, two loose bolts—easy enough to tighten.' },
      { zh: '力道差了点火候哟，小家伙！', en: 'Needs a bit more heat than that, little one!' }
    ],
    hurtHeavy: [
      { zh: '哎呦喂！主发条都崩弯啦——手真狠呢！', en: 'Oh dear! Bent the mainspring—what a punch!' },
      { zh: '齿轮散了一地！先收拾零件撤一步！', en: 'Gears everywhere! Scoop up the parts!' }
    ],
    counterCallout: [
      { zh: '大婶的工坊可不白挨打——回敬一锤！', en: "Auntie's shop hits back—take this hammer!" },
      { zh: '发条反弹！接好这招反击啰，小家伙！', en: 'Spring recoil! Catch this counter, little one!' }
    ],
    aftermathWin: [
      { zh: '咔哒一声，严丝合缝，收工喝茶啰！', en: 'Click—neat as clockwork. Time for tea!' },
      { zh: '工坊出品，从不掉链子！', en: 'Workshop craftsmanship—never slips a gear!' }
    ]
  },
  zero: {
    attack: [
      { zh: '冗余变量清除开始。齐射。', en: 'Purging redundant variables. Volley.' },
      { zh: '旧秩序的残片，在此归零。', en: 'Remnants of the old order—reduced to zero.' }
    ],
    attackHeavy: [
      { zh: '绝对火力覆盖。抹除坐标。', en: 'Absolute fire saturation. Erase the hex.' },
      { zh: '挣扎毫无意义。彻底湮灭。', en: 'Resistance is meaningless. Total erasure.' }
    ],
    hurtLight: [
      { zh: '……微不足道的摩擦。', en: '...Negligible friction.' },
      { zh: '装甲完整度仍在高位，无视。', en: 'Armor integrity high. Disregarding.' }
    ],
    hurtHeavy: [
      { zh: '……异常冲击读数。不可轻视。', en: '...Anomalous impact reading. Reassessing.' },
      { zh: '护甲受损超限……有趣。', en: 'Plating breach exceeds threshold... intriguing.' }
    ],
    counterCallout: [
      { zh: '反制协议启动。即刻清算。', en: 'Counter-protocol engaged. Liquidating.' },
      { zh: '以十倍火力回应挑衅。', en: 'Answering provocation tenfold.' }
    ],
    aftermathWin: [
      { zh: '一切重归寂静与秩序。', en: 'Silence and order restored.' },
      { zh: '结果早已写定。', en: 'The outcome was already written.' }
    ]
  }
};

/**
 * 确定性挑选某位 CO 的战斗台词（零 Math.random，用 seqId 轮换）。
 */
export function pickCoBattleLine(
  coId: CoId | null,
  category: CoBattleLineCategory,
  locale: LocaleId,
  seed: number
): string | null {
  if (!coId) return null;
  const pack = CO_BATTLE_LINES[coId];
  if (!pack) return null;
  const pair = pack[category];
  const line = pair[Math.abs(seed) % pair.length]!;
  return locale === 'en-US' ? line.en : line.zh;
}
