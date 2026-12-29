import type { CoId, CoPortraitVariant } from '../core/types';
import type { LocaleId } from '../i18n';

export interface CoEndgameSpeech {
  readonly coId: CoId;
  readonly expression: CoPortraitVariant;
  readonly text: string;
}

interface BilingualSpeechEntry {
  readonly expression: CoPortraitVariant;
  readonly zh: string;
  readonly en: string;
}

const VICTORY_SPEECHES: Readonly<Record<CoId, readonly BilingualSpeechEntry[]>> = {
  blaze: [
    {
      expression: 'happy',
      zh: '哈哈！看见没参谋？全速冲锋加上咱俩的配合，再厚的铁皮也得卷边儿！走，回营地请全连喝热可可！',
      en: 'Haha! Did you see that, Staff Officer? Full throttle plus our timing folds even the thickest steel! Hot cocoa on me back at camp!'
    },
    {
      expression: 'power',
      zh: '漂亮！这一仗打得跟刚出炉的脆饼一样痛快！等会儿战报盖完章，记得把我的坦克履带保养单也顺手批了啊！',
      en: 'Brilliant! That fight snapped as cleanly as fresh brittle! Once you stamp the ledger, slip my tank-tread maintenance sheet in too!'
    },
    {
      expression: 'happy',
      zh: '前线全清！我就说嘛，只要油箱满着、士气顶着，千折大陆上就没有冲不开的防线！',
      en: 'Frontline clear! Told you—with full fuel tanks and high spirits, no barricade on Foldland can hold us back!'
    },
    {
      expression: 'default',
      zh: '呼……炮管还烫手呢。干得好，参谋！下一张折页不管画着什么怪物，咱们照样一鼓作气掀翻它！',
      en: 'Whew… barrels are still hot. Fine work, Staff Officer! Whatever monster waits on the next page, we flip it just the same!'
    }
  ],
  claudia: [
    {
      expression: 'happy',
      zh: '阵地完整、伤亡受控、补给线丝毫未乱——这才是值得写入《野战教范》的标准答卷。辛苦了，参谋。',
      en: 'Positions intact, casualties controlled, supply lines unbroken—this is a textbook victory worthy of the Field Manual. Well done.'
    },
    {
      expression: 'default',
      zh: '每一道防线都按预定节拍落位，敌军的突破企图从第一回合起就注定徒劳。整理装备，准备下一阶段推进。',
      en: 'Every defensive line settled on schedule; their breakthrough was doomed from Day One. Ready the gear for our next advance.'
    },
    {
      expression: 'power',
      zh: '稳扎稳打从不会辜负信任。今天的胜果属于每一位守住格线的士兵，也属于你的冷静决断。',
      en: 'Steadfast discipline never betrays those who trust it. Today belongs to every soldier who held the hex—and to your calm command.'
    },
    {
      expression: 'happy',
      zh: '战区已归于安宁。让我替你把这份战报折整齐吧——这一页，我们赢得堂堂正正。',
      en: 'The sector is quiet at last. Let me crease this report neatly for you—we won this page with honor.'
    }
  ],
  robin: [
    {
      expression: 'happy',
      zh: '测风准确，弹着点分毫不差！从林冠哨塔往下看，整场战役就像一幅严丝合缝的绿色水彩画。',
      en: 'Wind readings spot-on, impacts right on the mark! From the canopy tower, this whole battle looked like a crisp watercolor.'
    },
    {
      expression: 'power',
      zh: '风已经把硝烟吹散了。翠林守望的旗帜仍旧飘在枝头——谢啦参谋，你的视野比苍鹰还锐利！',
      en: 'The breeze has already carried off the smoke. Verdant Watch banners still fly high—thanks, your sight is sharper than a hawk’s!'
    },
    {
      expression: 'default',
      zh: '丛林、高地、射界……所有地形都在帮我们说话。只要顺着风走，胜利自然会落进掌心。',
      en: 'Woods, ridges, sightlines… the terrain spoke on our behalf. Follow the wind, and victory lands right in your palm.'
    },
    {
      expression: 'happy',
      zh: '侦察队回传全线安全！走吧，树荫底下还留着刚摘的野浆果茶，庆祝咱们又赢了一场漂亮仗。',
      en: 'Scouts report all clear! Come on, there is fresh berry tea waiting in the shade to toast another clean win.'
    }
  ],
  dolly: [
    {
      expression: 'happy',
      zh: '锵锵——！连本带利大丰收！不仅拿下战区，军费账本上还多出一大截盈余，今晚加餐双倍蜂蜜松饼！',
      en: 'Ta-da! Principal plus interest—a total jackpot! Sector secured and the war chest is overflowing. Double honey pancakes tonight!'
    },
    {
      expression: 'power',
      zh: '哼哼，跟琥珀商会比算盘和手气？对面连本金都没保住呢！参谋，这笔合伙买卖太划算了！',
      en: 'Heh, matching wits and luck against the Amber Guild? They couldn’t even keep their stake! What a profitable partnership!'
    },
    {
      expression: 'happy',
      zh: '快快快，趁热盖章入库！这一仗打出了黄金级的投资回报率，我得在手账上贴三张金箔贴纸！',
      en: 'Quick, stamp it into the ledger while it’s hot! Gold-tier return on investment—this page gets three gold-foil stickers!'
    },
    {
      expression: 'default',
      zh: '补给充足、账目清白、敌军清场。放心吧，只要金币还在叮当作响，咱们的胜算就永远站在高处！',
      en: 'Supplies stocked, books balanced, hostiles cleared. As long as the coins keep jingling, the odds stay firmly in our favor!'
    }
  ],
  celine: [
    {
      expression: 'happy',
      zh: '所有星轨与火力网完美交汇。事实证明，最优雅的演算从来不需要多余的火药。干得极好，参谋。',
      en: 'Every trajectory and firing arc converged to the millimeter. Proof that the finest calculation never wastes powder. Superb work.'
    },
    {
      expression: 'default',
      zh: '蓝图上的每一条虚线都已经化为现实。请把这张战区折页归入典藏册——误差小于千分之一。',
      en: 'Every dotted line on the blueprint is now reality. File this theater sheet in the archives—margin of error under one-tenth of a percent.'
    },
    {
      expression: 'power',
      zh: '精准、克制、一击定音。蔚蓝高塔的望远镜里，今天的胜利闪烁着如蓝宝石般清澈的光泽。',
      en: 'Precise, measured, decisive. Through the Azure Tower lens, today’s triumph shines as clear as sapphire.'
    },
    {
      expression: 'happy',
      zh: '实验数据已经记录完毕，你的战术判断比我预估模型还要出色三分。下次推演，我期待更高的水准。',
      en: 'Telemetry recorded—your tactical instinct outperformed my projection by three full margins. I expect even higher brilliance next time.'
    }
  ],
  noah: [
    {
      expression: 'happy',
      zh: '哈，好险好险——不对，是稳操胜券！后勤车队一滴油都没漏，咱们又把不可能的补给线跑通啦！',
      en: 'Whew, close call—no, total control! Not a single drop of fuel spilled, and we pulled off another impossible supply run!'
    },
    {
      expression: 'default',
      zh: '只要螺丝拧紧、履带抹油，小兵也能扳倒铁巨人。参谋，谢谢你肯听我那些唠唠叨叨的整备建议。',
      en: 'Tighten the bolts, grease the treads, and even small crews topple iron giants. Thanks for listening to my fussy maintenance tips.'
    },
    {
      expression: 'happy',
      zh: '战损比预计低了不少！工兵班已经在收拾战场上的完好零件了，下一关咱们的家底会更厚实！',
      en: 'Losses came in way under forecast! The engineers are already salvaging spare parts—we’ll be even better equipped next fight!'
    },
    {
      expression: 'power',
      zh: '大获全胜！虽然我总爱多备两套应急方案，但有你在前线掌舵，看来一份计划就够他们喝一壶的了！',
      en: 'Total victory! I always pack two backup plans, yet with you steering the front, one sharp plan was plenty!'
    }
  ],
  hilda: [
    {
      expression: 'happy',
      zh: '雪原的风都替我们让路了！装甲列阵碾过去的那一刻，整片冰川都在跟着轰鸣——痛快！',
      en: 'Even the snowfield gales stepped aside! The moment our armored column rolled through, the whole glacier thundered—glorious!'
    },
    {
      expression: 'power',
      zh: '在霜铁壁垒面前，任何犹豫都会被冻成冰渣。你下令果断，我的重炮回响得同样干脆！',
      en: 'Before the Frost-Iron bulwark, hesitation freezes brittle. Your orders rang sharp, and my heavy guns answered in kind!'
    },
    {
      expression: 'default',
      zh: '防线推进完毕，风雪也挡不住钢铁的温度。喝一口姜汤暖暖手，下一场硬仗随时奉陪。',
      en: 'Line advanced—no blizzard cools warm steel. Have some ginger broth to warm your hands; we’re ready for the next hard fight.'
    },
    {
      expression: 'happy',
      zh: '干得好，参谋。把敌军碾碎在阵前的感觉，比拆开一整盒新浇筑的铁皮模型还要舒坦！',
      en: 'Fine job, Staff Officer. Crushing an offensive at the perimeter feels even better than unwrapping fresh cast-iron miniatures!'
    }
  ],
  seven: [
    {
      expression: 'happy',
      zh: '铛铛铛！骰子落定——满堂彩！我就说今天的幸运点数全站在咱们这边吧，参谋！',
      en: 'Ding-ding-ding! Dice down—jackpot! Told you every lucky pip on the board was rolling our way today!'
    },
    {
      expression: 'power',
      zh: '高风险、高回报，外加一点点不可复制的临场灵光！这一局的精彩程度，值得翻回录像再赏三遍！',
      en: 'High stakes, high payout, plus a dash of unrepeatable spark! A match this flashy deserves three instant replays!'
    },
    {
      expression: 'happy',
      zh: '运气固然重要，但能把牌面打成必胜局的，还得看你这位牌桌搭档！下一把继续梭哈？',
      en: 'Luck helps, sure—but turning the hand into a guaranteed win takes a partner like you! All-in again next round?'
    },
    {
      expression: 'default',
      zh: '收牌、结账、鸣金收兵！对手大概到现在还没想明白，咱们是怎么从指缝里翻出那张王牌的。',
      en: 'Fold the deck, tally the chips, sound the bells! They’re still wondering how we slipped that ace onto the table.'
    }
  ],
  ariel: [
    {
      expression: 'happy',
      zh: '战果已逐条核验完毕，零偏差。参谋，你今天的落子兼具果敢与分寸——大吉岭红茶刚好泡到最佳温度。',
      en: 'Outcomes verified line by line, zero variance. Your moves balanced audacity with restraint—and the Darjeeling has just reached peak warmth.'
    },
    {
      expression: 'default',
      zh: '这一页手记写得很漂亮。我会将所有战术细节仔细装订归档，以备日后更漫长的征途查阅。',
      en: 'This journal page reads gracefully. I shall bind every tactical detail into the dossier for the longer road ahead.'
    },
    {
      expression: 'power',
      zh: '秩序与默契终究胜过盲目的蛮力。能够站在你的桌案旁协助推演，是今日最令人欣慰的收获。',
      en: 'Order and harmony prevail over blind force. Assisting at your war table today has been a genuine pleasure.'
    },
    {
      expression: 'happy',
      zh: '全线捷报已签收。请稍作歇息，下一份战区卷宗我会在黎明前替你折好边角。',
      en: 'All-front victory logged and signed. Please rest a moment; I will crease the corners of the next dossier before dawn.'
    }
  ],
  cinder: [
    {
      expression: 'power',
      zh: '哼哈哈！在焦煤与红焰面前，脆弱的纸片城墙不堪一击！记好这一页——这是灰烬工业的凯歌！',
      en: 'Hah! Fragile paper walls crumble before furnace and flame! Mark this page—it is a triumph of Soot Industry!'
    },
    {
      expression: 'happy',
      zh: '蒸汽满压，铁蹄踏平一切阻碍！没想到你这位参谋倒也颇懂「火力即真理」的艺术。',
      en: 'Full steam pressure, iron treads flattening every obstacle! Turns out you understand the fine art of overwhelming firepower.'
    },
    {
      expression: 'default',
      zh: '战区已纳入焦土版图。加紧修筑烟囱与兵工厂，胜利只是扩张蓝图的第一道铆钉。',
      en: 'Sector absorbed into the Soot ledger. Raise the smokestacks and factories—victory is merely the first rivet.'
    },
    {
      expression: 'power',
      zh: '滚滚黑烟遮天蔽日，对手连撤退的鼓点都敲不齐了！痛快，再来下一场！',
      en: 'Black smoke blankets the sky and they can barely keep step in retreat! Magnificent—bring on the next front!'
    }
  ],
  cog: [
    {
      expression: 'happy',
      zh: '咔哒、咔哒——所有齿轮严丝合缝地咬合在胜利的刻度上。不错嘛，小家伙，你的布局比发条还精密。',
      en: 'Click, clack—every gear meshed right onto the victory notch. Not bad, little one; your layout runs smoother than clockwork.'
    },
    {
      expression: 'power',
      zh: '真是令人陶醉的机械交响。对手每走一步，都不过是在替我的钟表盒拧紧发条罢了。',
      en: 'What an intoxicating mechanical symphony. Every step they took merely wound the mainspring of my clockwork box.'
    },
    {
      expression: 'default',
      zh: '完胜。把战场上散落的黄铜零件都收好，我还能用它们拼出更迷人的玩意儿呢。',
      en: 'Flawless win. Gather the scattered brass gears from the field—I can craft something even more charming with them.'
    },
    {
      expression: 'happy',
      zh: '时间刚好停在最完美的瞬间。下次再陪我玩一盘棋吧，小家伙？',
      en: 'The hands stopped at the exact perfect second. Play another board with me soon, little one?'
    }
  ],
  zero: [
    {
      expression: 'default',
      zh: '演算终结。目标清除率百分之百，战局走势完全符合零号推演轨迹。',
      en: 'Calculation concluded. Target neutralization at one hundred percent; trajectory matched Zero’s projection exactly.'
    },
    {
      expression: 'power',
      zh: '多余的变量已全部归零。这就是绝对效率的证明。',
      en: 'All redundant variables reduced to zero. Such is the proof of absolute efficiency.'
    },
    {
      expression: 'happy',
      zh: '令人意外的同步率……你的决策频段，几乎与我的核心矩阵重合。',
      en: 'Unexpected synchronization… your tactical cadence nearly overlaps my core matrix.'
    },
    {
      expression: 'default',
      zh: '胜负已定。保存坐标，移交下一项战术演算任务。',
      en: 'Outcome locked. Coordinates archived; transitioning to the next tactical computation.'
    }
  ]
};

const DEFEAT_SPEECHES: Readonly<Record<CoId, readonly BilingualSpeechEntry[]>> = {
  blaze: [
    {
      expression: 'shocked',
      zh: '啧！可恶，冲得太急反被他们咬住侧翼了！别灰心参谋，修好履带咱们马上杀回去翻本！',
      en: 'Tch! Charged too hot and let them bite our flank! Chin up—patch the treads and we’ll roll right back for payback!'
    },
    {
      expression: 'serious',
      zh: '这一局算他们运气好……但我记住他们的火力交叉点了！重整队形，下一盘绝对把这页撕回来！',
      en: 'Lucky break for them this time… but I memorized their crossfire! Regroup—next round we take this page right back!'
    },
    {
      expression: 'serious',
      zh: '呜哇，装甲都打卷边了。咱们撤下来补满油料，调整好阵型再跟他们干一架！',
      en: 'Whoa, armor’s curled right back. Pull out, top off the fuel, tighten the formation, and give them round two!'
    }
  ],
  claudia: [
    {
      expression: 'serious',
      zh: '防线在关键节点失守了，责任在我。保存有生力量有序撤离——复盘每一个失误，下一次绝不重蹈覆辙。',
      en: 'The line broke at a pivotal hex; that responsibility is mine. Withdraw in order, review every flaw, and never repeat it.'
    },
    {
      expression: 'serious',
      zh: '敌军的攻势比预估更凶猛。退守二线重整补给，只要旗帜未倒，我们随时可以卷土重来。',
      en: 'Their offensive struck harder than projected. Regroup along the second line—so long as our banner stands, we return.'
    },
    {
      expression: 'shocked',
      zh: '……不得不下达撤退令了。记住今日的教训，参谋，真正的指挥官是在败局里磨出铁骨的。',
      en: '…I must order a withdrawal. Keep today’s lesson close—true commanders forge iron resolve in defeat.'
    }
  ],
  robin: [
    {
      expression: 'serious',
      zh: '风向突然乱了，视野被压制得太紧。先退回密林深处重整侦察网，下次让他们连箭影都摸不着！',
      en: 'The wind shifted and our sightlines got squeezed. Fall back into the canopy, reset our scouts, and strike unseen next time!'
    },
    {
      expression: 'shocked',
      zh: '糟了，高地被他们抢先卡死……撤吧参谋，留得林海在，咱们很快就能找到新的狙击位。',
      en: 'Darn, they locked down the ridge first… pull back for now. As long as the woods stand, we’ll find a cleaner angle.'
    },
    {
      expression: 'serious',
      zh: '这次射界没抢过对面。回去重新测绘风道和树冠掩体，下一局一定扳回来。',
      en: 'They beat us to the firing lanes this time. Let’s re-chart the wind and cover, then take the rematch.'
    }
  ],
  dolly: [
    {
      expression: 'shocked',
      zh: '哎呀呀亏大了！这波止损线必须马上拉响——撤撤撤，本金保住一半还能东山再起！',
      en: 'Yikes, heavy losses! Pull the stop-loss cord immediately—retreat! Save half the capital and we’ll bounce right back!'
    },
    {
      expression: 'serious',
      zh: '账面红字真刺眼……哼，先记在欠条上，等我重算经济节拍，下次连本带息全讨回来！',
      en: 'Red ink on the ledger stings… fine, put it on their tab! Once I rework the cash flow, I’m collecting with interest!'
    },
    {
      expression: 'serious',
      zh: '这次投资踩了暗雷。别沮丧参谋，真正的商队从不靠一趟货运定输赢，重开一局！',
      en: 'Hit a bad snag on this venture. Don’t sulk—a real guild never rests its fate on one caravan. Let’s run it again!'
    }
  ],
  celine: [
    {
      expression: 'serious',
      zh: '演算出现了未预见的偏差……看来我们对敌方先手权的权重估低了。记录残局，重新校正直角尺。',
      en: 'An unforeseen variance entered the equation… we underweighted their initiative. Archive the board and recalibrate.'
    },
    {
      expression: 'shocked',
      zh: '火力网竟被提前撕开缺口？有意思……我已标记全部薄弱坐标，下一轮推演不会再给他们机会。',
      en: 'They punctured the firing grid early? Intriguing… every weak coordinate is now marked. They won’t get a second opening.'
    },
    {
      expression: 'serious',
      zh: '暂且战略性撤离。失败的实验同样产出珍贵数据，下一局的结果将彻底改写。',
      en: 'Tactical withdrawal for now. A failed trial still yields vital data—the next iteration will rewrite this outcome.'
    }
  ],
  noah: [
    {
      expression: 'shocked',
      zh: '哎哟，补给线断得太突然了！全员优先抢救受损车体撤回营地——咱们修好装备再战一回合！',
      en: 'Oh no, the supply line snapped too fast! Salvage every damaged rig back to base—we’ll repair and go again!'
    },
    {
      expression: 'serious',
      zh: '抱歉参谋，备用方案没能撑住正面缺口……让我把战损清单整理好，下一盘咱们从头稳住阵脚。',
      en: 'Sorry, Staff Officer, my backup plan couldn’t plug that breach… give me a minute to tally repairs and we’ll steady the line.'
    },
    {
      expression: 'serious',
      zh: '这仗啃得太硬了。好在大部分机组都安全撤出来了，重新部署一定能找到突破口！',
      en: 'That one was too tough to crack. Thankfully most crews got out safe—redeploy and we’ll find the seam!'
    }
  ],
  hilda: [
    {
      expression: 'serious',
      zh: '可恶，装甲阵还没顶到纵深就被截断了！撤回去重锻履带，下一次我要亲手轰碎他们的前哨！',
      en: 'Blast it, our column got cut before reaching depth! Fall back, reforge the treads, and next time I’ll shatter their post myself!'
    },
    {
      expression: 'shocked',
      zh: '风雪把退路压得死紧……暂时收兵！冰雪消融之前，这笔账霜铁军团绝不会忘。',
      en: 'The gale squeezed our retreat tight… pull back for now! Frost-Iron never forgets a debt before the thaw.'
    },
    {
      expression: 'serious',
      zh: '输给更猛的炮火没什么好辩解的——调整兵种配比，咱们马上杀个回马枪！',
      en: 'No excuses when heavier guns win the exchange—adjust the unit mix and hit them on the rebound!'
    }
  ],
  seven: [
    {
      expression: 'shocked',
      zh: '哇啊，怎么关键一手摇出了最小点！哈哈别急，牌桌上哪有常胜将军，洗牌重来！',
      en: 'Whoa, snake eyes on the clutch roll! Hey, no one sweeps every table—shuffle the deck and deal again!'
    },
    {
      expression: 'serious',
      zh: '这一把赌得有点太险，被对面抓了个正着。不过我已经摸清他们的出牌习惯了，下把翻盘！',
      en: 'Pushed the bet a hair too far and got caught. Still, I’ve read their tells now—comeback next hand!'
    },
    {
      expression: 'serious',
      zh: '筹码见底，暂时离桌喘口气。等好运转回来，咱们连着翻倍赢回来！',
      en: 'Chips hit zero—step back for a breather. The second luck swings back, we double down and clear the felt!'
    }
  ],
  ariel: [
    {
      expression: 'serious',
      zh: '战局已经失去平衡，继续硬撑只会徒增伤亡。请先撤回指挥帐篷，我已将关键转折点折角标记，我们重新推演。',
      en: 'The balance has tipped beyond recovery; pushing on only costs lives. Return to the tent—I have dog-eared every turning point for a rematch.'
    },
    {
      expression: 'shocked',
      zh: '……看来这一页手记写得过于坎坷了。不过请放心，只要沙盘仍在桌上，我们就有改写结局的余地。',
      en: '…This page proved far rougher than hoped. Yet so long as the diorama rests on our table, we can still rewrite the ending.'
    },
    {
      expression: 'serious',
      zh: '先保存剩余编队吧。喝口温茶稳住心神，刚才的败笔正是下一场胜局的伏笔。',
      en: 'Preserve the remaining squads. Take a sip of warm tea—today’s misstep is the blueprint for tomorrow’s triumph.'
    }
  ],
  cinder: [
    {
      expression: 'shocked',
      zh: '什么？！连煤烟重甲都被压制住了？撤回熔炉重整火力——下次我要把整片地图烧成焦炭！',
      en: 'What?! Even Soot armor pushed back? Retreat to the furnace and stoked the boilers—next time I scorch the whole map!'
    },
    {
      expression: 'serious',
      zh: '哼，这群纸片兵比想象中难啃。先退一步蓄满蒸汽压力，复仇之火很快就会复燃！',
      en: 'Hmph, these paper troops bite harder than expected. Pull back and build steam—the flames of vengeance will roar back!'
    },
    {
      expression: 'serious',
      zh: '暂时失利罢了！重铸炮管，下一场绝不留情！',
      en: 'A temporary setback, nothing more! Recast the barrels—no mercy next time!'
    }
  ],
  cog: [
    {
      expression: 'shocked',
      zh: '哎呀……发条居然卡住了？真罕见呢。算了，小家伙，把散落的齿轮捡回来，咱们重新上紧弦再试一次。',
      en: 'Oh my… the mainspring jammed? How rare. Gather the scattered gears, little one; let’s wind it tight and try again.'
    },
    {
      expression: 'serious',
      zh: '节拍乱了半拍，整个机芯就跟着停摆了。真可惜——下次我会把误差修到零。',
      en: 'Off by half a beat, and the entire movement stalls. A pity—next time I’ll file the tolerance down to zero.'
    },
    {
      expression: 'serious',
      zh: '这一局算他们拨慢了我的表针。记住这个教训，下一盘再好好算账。',
      en: 'They slowed my clock hands this round. Remember the lesson—we settle the score next board.'
    }
  ],
  zero: [
    {
      expression: 'serious',
      zh: '警告：推演偏差超出阈值，强制终止当前战局。正在重构最优解矩阵。',
      en: 'Warning: variance exceeded threshold; terminating engagement. Rebuilding optimal solution matrix.'
    },
    {
      expression: 'shocked',
      zh: '异常结果已记录。核心逻辑需要针对敌方模式进行二次迭代。',
      en: 'Anomalous outcome logged. Core logic requires a second iteration against hostile patterns.'
    },
    {
      expression: 'serious',
      zh: '当前路径不可行。重置坐标，立即准备下一轮演算。',
      en: 'Current branch unviable. Resetting coordinates for the next simulation pass.'
    }
  ]
};

/**
 * 为参战我方 CO（双将时可随机择一）抽取一条贴合性格的胜负感言（纯函数，支持外部注入随机源以便单测）。
 */
export function pickCoEndgameSpeech(
  cos: readonly CoId[],
  isVictory: boolean,
  locale: LocaleId,
  randomVal: number = Math.random()
): CoEndgameSpeech {
  const safeCos = cos.length > 0 ? cos : (['blaze'] as const);
  const clampedRand = Number.isFinite(randomVal) ? Math.abs(randomVal) : 0;
  const coIdx = Math.floor(clampedRand * 97) % safeCos.length;
  const coId = safeCos[coIdx] ?? 'blaze';
  const pool = isVictory ? VICTORY_SPEECHES[coId] : DEFEAT_SPEECHES[coId];
  const lineIdx = Math.floor(clampedRand * 1009) % pool.length;
  const entry = pool[lineIdx] ?? pool[0]!;
  return {
    coId,
    expression: entry.expression,
    text: locale === 'en-US' ? entry.en : entry.zh
  };
}
