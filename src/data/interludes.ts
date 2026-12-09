import type { StoryDialogueLine } from '../core/types';

export type InterludeBackdropId =
  | 'command_tent'
  | 'crimson_hangar'
  | 'trench_dawn'
  | 'troop_train'
  | 'forest_campfire'
  | 'azure_tower'
  | 'amber_teahouse';

export type InterludePropId =
  | 'old_silicon_strip'
  | 'cinder_letter'
  | 'seven_ious'
  | 'purple_scarf'
  | 'old_hangar_key';

export type InterludeBeat =
  | { readonly kind: 'line'; readonly line: StoryDialogueLine }
  | { readonly kind: 'narration'; readonly text: string }
  | {
      readonly kind: 'prop';
      readonly propId: InterludePropId;
      readonly caption: string;
    }
  | {
      readonly kind: 'choice';
      readonly prompt: string;
      readonly options: readonly {
        readonly id: string;
        readonly label: string;
        readonly reply: readonly StoryDialogueLine[];
      }[];
    };

export interface InterludeSpec {
  readonly id: string;
  readonly beforeMapId: string;
  readonly afterMapId?: string;
  readonly title: string;
  readonly locationLabel: string;
  readonly timeLabel: string;
  readonly backdrop: InterludeBackdropId;
  readonly beats: readonly InterludeBeat[];
}

export const INTERLUDES: readonly InterludeSpec[] = [
  {
    id: 'interlude_0',
    beforeMapId: 'prologue_0_1',
    title: '报到日',
    locationLabel: '联合指挥帐篷 · 东境前哨',
    timeLabel: '新历秋 · 清晨六点十分',
    backdrop: 'command_tent',
    beats: [
      {
        kind: 'narration',
        text: '清晨的纸页上还沾着霜气。联合司令部发来的战地参谋任命书刚盖好火漆，你站在东境前哨指挥帐篷外，门缝里飘出一点红茶香味。'
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'ariel',
          side: 'left',
          expression: 'default',
          mood: 'calm',
          text: '请进。门帘左边那摞是《东境前哨条例汇编》，右手边这杯大吉岭还有六十八度——我是战情秘书爱芮尔，欢迎报到，新任参谋。'
        }
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'ariel',
          side: 'left',
          expression: 'default',
          mood: 'calm',
          text: '签收表一共三页。顺带一提，红茶凉了会发涩，条例看慢了则会耽误早操……您可以自己挑先碰哪一样。'
        }
      },
      {
        kind: 'choice',
        prompt: '桌上左手边摆着三页签收表，右手边冒着热红茶白气——你先伸手拿哪一样？',
        options: [
          {
            id: 'tea',
            label: '端起热红茶先润润嗓子',
            reply: [
              {
                speakerCo: 'ariel',
                side: 'left',
                expression: 'happy',
                mood: 'calm',
                text: '明智的选择。茶杯底下压着我用铅笔标好的要点摘要，足够您一边喝茶一边省去翻前两页的时间。'
              }
            ]
          },
          {
            id: 'briefing',
            label: '乖乖拿起五页简报与钢笔',
            reply: [
              {
                speakerCo: 'ariel',
                side: 'left',
                expression: 'default',
                mood: 'calm',
                text: '……真是一位规矩得让人感动的新参谋。红茶我替您放在铜暖炉边温着，钢笔墨水刚灌满，请用。'
              }
            ]
          }
        ]
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'blaze',
          side: 'right',
          expression: 'happy',
          mood: 'excited',
          text: '砰——！哈！新来的参谋到了没有？！听说司令部派了个能把一整本沙盘条例背下来的聪明脑袋——来来来，搭把手！'
        }
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'ariel',
          side: 'left',
          expression: 'serious',
          mood: 'calm',
          text: '布雷兹队长，请别用卷成筒的《战地补给手册》去敲参谋的肩膀。那份文件昨天刚用热胶装订好。'
        }
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'blaze',
          side: 'right',
          expression: 'shocked',
          mood: 'smug',
          text: '呃？！这玩意原来是补给手册啊！我还当成谁顺手折的指挥棒呢——反正超过五页的纸我看着就困，不如拿去拍蚊子！'
        }
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'ariel',
          side: 'left',
          expression: 'default',
          mood: 'calm',
          text: '东境十月没有蚊子。不过您左肩装甲板挂了半片干树叶，顺带一提，多莉小姐刚刚电台问起您是不是又把她新借的扳手塞进炮塔了。'
        }
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'blaze',
          side: 'right',
          expression: 'shocked',
          mood: 'angry',
          text: '啥？！那明明是我昨天顺手放在工具箱上的……等等，外头哪来这么响的蒸汽哨声？！'
        }
      },
      {
        kind: 'narration',
        text: '话音刚落，东岸铁桥方向炸开三发红色信号弹。爱芮尔淡定地合上手表盖，布雷兹已经抓起桌边铁锤冲出了帐篷——第一场实操课，提前到餐前开始。'
      }
    ]
  },
  {
    id: 'interlude_1',
    afterMapId: 'prologue_0_1',
    beforeMapId: 'prologue_0_2',
    title: '旧硅晶条',
    locationLabel: '绯红修理坞 · 夜班泊位',
    timeLabel: '0-1 战后 · 深夜',
    backdrop: 'crimson_hangar',
    beats: [
      {
        kind: 'narration',
        text: '东岸铁桥的硝烟还没散净，夜班修理坞里浮着松香焊油与麦饼焦香。'
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'blaze',
          side: 'left',
          expression: 'happy',
          mood: 'calm',
          text: '咔咔……成了！今天桥头卡得真漂亮，不愧是能耐着性子看五页条例的新参谋。'
        }
      },
      {
        kind: 'prop',
        propId: 'old_silicon_strip',
        caption: '从敌官遗落铁匣里撬出的焦黑金属片：三十年前「静电浩劫」前的旧硅封装工艺，断面仍带着微弱余温。'
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'ariel',
          side: 'right',
          expression: 'serious',
          mood: 'calm',
          text: '这批旧硅晶条的封装纹路，比市面上常见的民用产线还要早一个世代……先单独封进锡纸袋留档吧。'
        }
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'blaze',
          side: 'left',
          expression: 'default',
          mood: 'smug',
          text: '盯着小铁片看半天不眼花吗？趁热垫块烤麦饼，剩下的脑筋明天再转。'
        }
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'dolly',
          side: 'right',
          expression: 'happy',
          mood: 'excited',
          text: '滋啦——大哥！赤岩窄谷三道战壕全刨通啦！我新磨的黄铜钻头嗡嗡转得飞快！'
        }
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'dolly',
          side: 'right',
          expression: 'serious',
          mood: 'angry',
          text: '顺带警告！谁敢偷挖冰在补给箱最里层的焦糖布丁，明早我就拿钻头敲他头盔！'
        }
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'blaze',
          side: 'left',
          expression: 'shocked',
          mood: 'smug',
          text: '啥？！谁稀罕你那半融不融的甜糊糊！我这铁巴掌连罐口都塞不进去！'
        }
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'ariel',
          side: 'right',
          expression: 'happy',
          mood: 'calm',
          text: '烤麦饼我替两位打包进了油纸袋。天亮前该往赤岩窄谷出发了，再晚布丁可真要化了。'
        }
      }
    ]
  },
  {
    id: 'interlude_2',
    afterMapId: 'prologue_0_2',
    beforeMapId: 'prologue_0_3',
    title: '翻墙来的狐狸',
    locationLabel: '赤岩窄谷 · 战壕哨位',
    timeLabel: '0-2 战后 · 破晓',
    backdrop: 'trench_dawn',
    beats: [
      {
        kind: 'narration',
        text: '熬过赤岩窄谷第六个黎明，沙袋墙上结了一层薄霜，谷口外留下几串杂乱的轻型车辙。'
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'dolly',
          side: 'left',
          expression: 'happy',
          mood: 'excited',
          text: '呼——终于能歇一口气！今天非把藏在工具箱最底下的焦糖布丁炫个精光……咦？！'
        }
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'dolly',
          side: 'left',
          expression: 'shocked',
          mood: 'angry',
          text: '布丁怎么只剩半罐啦！！大哥！你老实交代是不是半夜拿大扳手偷舀了？！'
        }
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'blaze',
          side: 'right',
          expression: 'shocked',
          mood: 'angry',
          text: '冤枉啊！！老子刚拧完履带销钉，满手黑机油往哪儿舀你那小玻璃罐？！'
        }
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'robin',
          side: 'right',
          expression: 'happy',
          mood: 'smug',
          text: '抱歉抱歉，守夜冻得耳朵直抖，借贵宝地半杯甜品暖暖胃啰——焦糖脆壳烤得真不赖嘛！'
        }
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'dolly',
          side: 'left',
          expression: 'serious',
          mood: 'angry',
          text: '喀哒喀哒！哪来的绿兜帽小狐狸，居然敢顺着通风管翻墙偷吃我的战略储备！！'
        }
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'blaze',
          side: 'left',
          expression: 'serious',
          mood: 'angry',
          text: '站住别跑！拿个小木勺就想溜——多莉，把你那把八号大扳手借我掷过去！'
        }
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'robin',
          side: 'right',
          expression: 'default',
          mood: 'calm',
          text: '别急着砸啰，大铁罐头。前哨桥镇那头刚探明：敌方火炮正缩在步兵背后等你们撞墙呢。'
        }
      },
      {
        kind: 'narration',
        text: '多莉嘟囔着留在窄谷收尾工事，布雷兹、爱芮尔与新参谋领着这只嘴欠却灵通的小狐狸，迎着晨风北出桥镇。'
      }
    ]
  },
  {
    id: 'interlude_3',
    afterMapId: 'prologue_0_3',
    beforeMapId: 'campaign_1_1',
    title: '北上列车',
    locationLabel: '千折跨区补给列车 · 车厢',
    timeLabel: '0-3 战后 · 午后',
    backdrop: 'troop_train',
    beats: [
      {
        kind: 'narration',
        text: '煤油补给专列哐当哐当向北驶去，窗外砖墙渐少，湿润的松林绿意一路漫上铁轨。'
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'robin',
          side: 'right',
          expression: 'happy',
          mood: 'smug',
          text: '这叫『疾风狐伪装课』哦！你们这身大红漆不插满松枝，进林子简直像颗会走路的熟番茄！'
        }
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'blaze',
          side: 'left',
          expression: 'shocked',
          mood: 'angry',
          text: '阿嚏——！别往我领口塞湿松针！刚才炊事班大叔还差点把我当成移动松柴炉拖去烧水！'
        }
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'ariel',
          side: 'left',
          expression: 'default',
          mood: 'calm',
          text: '车厢连接处风大，两位请把工具箱扣紧。顺带一提，翠林守望的先锋传令兵刚送来一封短笺。'
        }
      },
      {
        kind: 'narration',
        text: '淡青色信封里压着一片干松叶，字迹清秀极简：「……林风有杂音。北门已开，请带点心，别大喊大叫。——静默」'
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'robin',
          side: 'right',
          expression: 'default',
          mood: 'calm',
          text: '希尔达姐眼伤后一直靠双耳听风辨位啰。她数炮声落点比算盘还准，最怕谁在旁边瞎嚷嚷。'
        }
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'blaze',
          side: 'left',
          expression: 'serious',
          mood: 'calm',
          text: '明白，进林子我尽量把嗓门压低……咦，车窗缝里飘进来的这股刺鼻黑煤烟味是怎么回事？'
        }
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'ariel',
          side: 'left',
          expression: 'serious',
          mood: 'calm',
          text: '风向来自苍翠界碑方向。看来煤烟辛迪加的先遣队，比联军早半步摸进了松林。'
        }
      },
      {
        kind: 'narration',
        text: '蒸汽汽笛拖出一声低鸣，列车缓缓减速滑入苍翠林带边缘，林梢浓雾正悄然合拢。'
      }
    ]
  },
  {
    id: 'interlude_4',
    afterMapId: 'campaign_1_1',
    beforeMapId: 'campaign_1_2',
    title: '营火与战书',
    locationLabel: '苍翠林间空地 · 营火旁',
    timeLabel: '1-1 战后 · 暮夜',
    backdrop: 'forest_campfire',
    beats: [
      {
        kind: 'narration',
        text: '林间白雾散尽后，松脂营火劈啪作响，铁盘上烤松果甜饼的香气飘满空地。'
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'blaze',
          side: 'left',
          expression: 'default',
          mood: 'angry',
          text: '真是见鬼，那个戴高礼帽的家伙撒完满地黑烟，撤退前还要朝树梢行个礼，算哪门子规矩？'
        }
      },
      {
        kind: 'prop',
        propId: 'cinder_letter',
        caption: '挂在界碑树杈上的黑底烫金卡：「致苍翠与绯红诸君：谢幕非终曲，谨留小礼，候驾蔚蓝海湾。——灰烬男爵」'
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'robin',
          side: 'right',
          expression: 'happy',
          mood: 'smug',
          text: '咳咳——『诸君且看追光灯下，下一幕已在海湾奏响！』怎么样，学得像不像那位戏精老爷啰？'
        }
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'hilda',
          side: 'right',
          expression: 'happy',
          mood: 'calm',
          text: '……声音捏高了半音，倒挺神似。'
        }
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'hilda',
          side: 'right',
          expression: 'serious',
          mood: 'calm',
          text: '……嘘。别说话。南边传来雨水砸在铁皮上的响声，很急，味道发酸——是蔚蓝空港。'
        }
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'blaze',
          side: 'left',
          expression: 'serious',
          mood: 'excited',
          text: '啥？！蔚蓝那对老邻居在酸雨里挨打？甜饼打包塞口袋，咱们连夜赶过去搭把手！'
        }
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'robin',
          side: 'right',
          expression: 'default',
          mood: 'excited',
          text: '松果饼我多带两兜！走近路穿林脊，天亮前就能望见银蓝海湾的灯塔啰！'
        }
      },
      {
        kind: 'narration',
        text: '众人踩灭余烬连夜拔营，循着海风与远雷的方向，急行前往雨幕笼罩的蔚蓝峡湾。'
      }
    ]
  },
  {
    id: 'interlude_5',
    afterMapId: 'campaign_1_2',
    beforeMapId: 'campaign_1_3',
    title: '塔台茶会',
    locationLabel: '蔚蓝海岸观云塔台',
    timeLabel: '1-2 战后 · 细雨午后',
    backdrop: 'azure_tower',
    beats: [
      {
        kind: 'narration',
        text: '酸雨停歇后，空港悬崖塔台依然湿漉漉的。诺亚老爷子支起红泥小炭炉烧水泡茶，赛琳则趴在铁栏杆边拿抹布心疼地擦着「苍隼」尾翼刮花的蓝色水漆。'
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'celine',
          side: 'right',
          expression: 'serious',
          mood: 'angry',
          text: '老爷子您老评评理！刚才若不是您在云底故意把气压往下多按了半格，我那漂亮的大回环怎么会擦到防空塔天线？！'
        }
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'noah',
          side: 'left',
          expression: 'happy',
          mood: 'smug',
          text: '哼，毛躁丫头不知感恩。不把云压按下来替你遮眼，对面那几门高射炮早拿你当风筝点了——柑橘苏打少喝两口，嗓子都飘了。'
        }
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'ariel',
          side: 'left',
          expression: 'default',
          mood: 'calm',
          text: '两位其实配合得误差不足半秒。顺带一提，诺亚先生，您这张手绘海图右下方标着的海拔气压比……是不是抄错了小数点？'
        }
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'noah',
          side: 'left',
          expression: 'happy',
          mood: 'calm',
          text: '哦？连秘书小姐也懂老头子这套旧潮汐尺法？这片海湾一逢南酸雨，风阻系数可跟太阳天不是一回事哟。'
        }
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'ariel',
          side: 'left',
          expression: 'default',
          mood: 'calm',
          text: '按照旧式海岸气压比，雨幕密度每增一成、弹道与航速应乘零点三七的修正系数——若只套晴天表，西南那堵管墙风口会偏掉三格半。'
        }
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'noah',
          side: 'left',
          expression: 'serious',
          mood: 'calm',
          text: '……零点三七？小丫头，这种十年前老前线炮长在风洞里拿命试出来的死口诀，现如今可没几本民用书上还敢印着哩。'
        }
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'ariel',
          side: 'left',
          expression: 'default',
          mood: 'calm',
          text: '……您过奖了，诺亚先生。我只是前年整理后勤部旧归档年鉴时，顺手替破损那页补录过抄本罢了。请用茶。'
        }
      },
      {
        kind: 'narration',
        text: '诺亚接过滚烫茶盏，隔着袅袅白雾安静地打量了爱芮尔两秒，没再往下追问，只慢悠悠抿了一口茶：“好茶，就是泡得太规矩了点。”'
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'celine',
          side: 'right',
          expression: 'happy',
          mood: 'excited',
          text: '喂！你们俩打完茶谜没有？塔台电报机响半天啦——南边琥珀财团的克劳迪娅大小姐寄来一封加盖金漆印章的催命快递！'
        }
      },
      {
        kind: 'narration',
        text: '信里只有漂亮得像财务报表的两行花体字：「辛迪加擅自焊接黄铜城墙，截断三条运河关税。拆墙费与军费全额报销，速来签约。——黄金齿轮」。'
      }
    ]
  },
  {
    id: 'interlude_6',
    afterMapId: 'campaign_1_3',
    beforeMapId: 'campaign_1_4',
    title: '账本与骰子',
    locationLabel: '琥珀运河茶寮 · 二楼账房',
    timeLabel: '1-3 战后 · 傍晚',
    backdrop: 'amber_teahouse',
    beats: [
      {
        kind: 'narration',
        text: '运河上的黄铜焊烟还没飘远，琥珀茶寮已经点亮琉璃灯，紫檀桌角高高叠着赤字红皮账本。'
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'claudia',
          side: 'left',
          expression: 'happy',
          mood: 'calm',
          text: '拆墙耗弹与运河清淤共计四千八百二十 G。辛苦各位了，双倍违约金我会一分不少记在辛迪加账上。'
        }
      },
      {
        kind: 'prop',
        propId: 'seven_ious',
        caption: '赛文推门时甩在桌面的泛黄纸叠：其中最上面一张写着「上月船坞透支六千 G，胜后七日连本兑付」。'
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'seven',
          side: 'right',
          expression: 'happy',
          mood: 'smug',
          text: '嘿，大小姐，赢了仗就别板着算盘啦！我刚替同盟省下三成弹药，那几张白条是不是该打个对折？'
        }
      },
      {
        kind: 'choice',
        prompt: '看着克劳迪娅捏紧折扇、赛文笑嘻嘻晃响骨骰，你决定站到哪一边？',
        options: [
          {
            id: 'audit',
            label: '接过红钢笔帮克劳迪娅对账',
            reply: [
              {
                speakerCo: 'claudia',
                side: 'left',
                expression: 'happy',
                mood: 'smug',
                text: '新参谋果然通情达理。作为专业配合的谢礼，今晚船坞先扣掉赛文先生一箱加急弹药折现吧。'
              }
            ]
          },
          {
            id: 'dice',
            label: '陪赛文猜一把大还是小',
            reply: [
              {
                speakerCo: 'seven',
                side: 'right',
                expression: 'happy',
                mood: 'excited',
                text: '哈哈，还是参谋懂行！可惜大小姐的折扇敲手背比我的骰子快半拍，利息又翻倍啰！'
              }
            ]
          }
        ]
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'ariel',
          side: 'left',
          expression: 'serious',
          mood: 'calm',
          text: '两位请先看这支玻管。这是刚从运河管墙底挖出的紫泥水样，气味与酸雨不同，正在往东岸漫延。'
        }
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'claudia',
          side: 'left',
          expression: 'serious',
          mood: 'calm',
          text: '泥沼把气垫船航道堵死，可比几张旧欠条贵多了。今晚账房先封笔，全员备船。'
        }
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'seven',
          side: 'right',
          expression: 'default',
          mood: 'excited',
          text: '赌桌上最讨厌拖泥带水。走吧，气垫队满油待命，今晚直接端掉东岸湿地的泥坑老巢！'
        }
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'claudia',
          side: 'left',
          expression: 'happy',
          mood: 'smug',
          text: '顺带一提，赛文先生，这一趟出动的所有油费我已经先给你满舱记在公账上了。'
        }
      },
      {
        kind: 'narration',
        text: '茶寮灯火映着运河水波，琥珀双雄合上账簿与骰盒，领着联军连夜驶向雾气沉沉的东岸泥沼。'
      }
    ]
  },
  {
    id: 'interlude_7',
    afterMapId: 'campaign_1_4',
    beforeMapId: 'campaign_2_1',
    title: '紫围巾',
    locationLabel: '联合指挥大帐 · 补给晚宴',
    timeLabel: '1-4 战后 · 夜宴',
    backdrop: 'command_tent',
    beats: [
      {
        kind: 'narration',
        text: '琥珀水道贯通这晚，四邦先遣队头一回把行军灶搬进同一顶大帐篷，铁锅咕嘟作响，麦饼、苏打与乌龙茶挤满长桌。'
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'blaze',
          side: 'left',
          expression: 'happy',
          mood: 'excited',
          text: '哈哈！还是大锅炖肉配烤麦饼最解乏！来，先替东境泥坑里捞回来的伙计干一杯！'
        }
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'celine',
          side: 'right',
          expression: 'happy',
          mood: 'smug',
          text: '少抢我的冰镇柑橘苏打，铁罐头！再喝光我明早高空巡逻可没饮料提神了。'
        }
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'noah',
          side: 'right',
          expression: 'default',
          mood: 'calm',
          text: '年轻人少喝点冰气水，大晚上寒气重，来老朽这儿舀半碗热菜汤暖暖胃。'
        }
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'seven',
          side: 'right',
          expression: 'happy',
          mood: 'smug',
          text: '今晚谁赢了泥沼归谁算头彩——不过桌上这锅肉，我看布雷兹队长已经先赢走半锅啰。'
        }
      },
      {
        kind: 'prop',
        propId: 'purple_scarf',
        caption: '爱芮尔从驿站带回系着碎花绳的牛皮纸包，歪扭便条写着：「给红头发那位打洞很利落的小家伙。湿气重，围上别冻着——爱你们的齿轮大婶」'
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'blaze',
          side: 'left',
          expression: 'shocked',
          mood: 'angry',
          text: '全员退后！！对面工坊老太太寄来的包裹，里头该不会藏着定时引信吧？！'
        }
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'dolly',
          side: 'left',
          expression: 'happy',
          mood: 'calm',
          text: '咔哒……我用钻头尖挑开油纸了！不是炸药，是条松软暖和的紫毛线围巾，还夹着一袋蜂蜜核桃酥！'
        }
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'hilda',
          side: 'right',
          expression: 'default',
          mood: 'calm',
          text: '……针脚很密，边角收得不急不躁。'
        }
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'claudia',
          side: 'right',
          expression: 'serious',
          mood: 'calm',
          text: '手织双股羊绒加上炭火烘核桃，单论工坊总管的手艺确实值四位数……可惜这位老太太站在对手那边。'
        }
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'robin',
          side: 'left',
          expression: 'happy',
          mood: 'smug',
          text: '嘻嘻，人家还专门夸多莉打洞利落呢！不过吃归吃，明天中线三座电塔可不会自动熄火啰。'
        }
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'ariel',
          side: 'right',
          expression: 'serious',
          mood: 'calm',
          text: '茶水收一收，各位请看中线河谷简图。穿过这片阵地，我们就要面对煤烟辛迪加真正的幕后总控了。'
        }
      }
    ]
  },
  {
    id: 'interlude_8',
    afterMapId: 'campaign_2_1',
    beforeMapId: 'campaign_2_2',
    title: '杂音',
    locationLabel: '联合指挥大帐 · 深夜沙盘室',
    timeLabel: '2-1 战后 · 深夜',
    backdrop: 'command_tent',
    beats: [
      {
        kind: 'narration',
        text: '中线电塔收复后的深夜，帐篷外虫声安静得反常，油灯火苗在沙盘边轻轻晃动。'
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'ariel',
          side: 'left',
          expression: 'serious',
          mood: 'calm',
          text: '……『胜率收敛于百分之零点零三』。零号这套冰冷的调度频率，果然还在。'
        }
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'noah',
          side: 'right',
          expression: 'default',
          mood: 'calm',
          text: '茶凉了可苦得慌，丫头。这人听声比那礼帽小子还冷几分——别自个儿把弦绷断啰。'
        }
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'ariel',
          side: 'left',
          expression: 'default',
          mood: 'calm',
          text: '……谢谢您，诺亚先生。只是听到那段熟悉的演算杂音，一时走了神。'
        }
      },
      {
        kind: 'narration',
        text: '门帘外忽然传来压低嗓音却盖不住兴奋的争吵声——布雷兹和多莉正蹲在炭盆边，拿木炭在沙地上狂画双机合击箭头。'
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'blaze',
          side: 'left',
          expression: 'happy',
          mood: 'excited',
          text: '听我的！明早冲要塞就叫『炽拳碎石机』！一听就像能把三道铁门砸扁！'
        }
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'dolly',
          side: 'right',
          expression: 'serious',
          mood: 'angry',
          text: '太土啦！明明叫『天元钻头暴击锤』才带感！嗡嗡咔哒一声直接钻穿它！'
        }
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'ariel',
          side: 'left',
          expression: 'happy',
          mood: 'calm',
          text: '……咳。两位队长的起名热忱我记在备忘里了，不如折中定名『双重轰鸣』如何？'
        }
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'dolly',
          side: 'right',
          expression: 'happy',
          mood: 'excited',
          text: '双重轰鸣？！哇——听着像两台引擎一块炸响！大哥，这回听爱芮尔秘书的！'
        }
      }
    ]
  },
  {
    id: 'interlude_9',
    afterMapId: 'campaign_2_2',
    beforeMapId: 'campaign_2_3',
    title: '急电',
    locationLabel: '千折跨区补给列车 · 前车厢',
    timeLabel: '2-2 战后 · 黎明前',
    backdrop: 'troop_train',
    beats: [
      {
        kind: 'narration',
        text: '刚击穿东境要塞防线的先锋部队连夜折返专列，铁轨接缝在全速行驶中发出急促咔嗒声。'
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'blaze',
          side: 'left',
          expression: 'serious',
          mood: 'angry',
          text: '主力全卡在东段调度线回不来！要是让那台大铁疙瘩踏过前线大道，后方补给营全得完蛋！'
        }
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'ariel',
          side: 'right',
          expression: 'serious',
          mood: 'calm',
          text: '我已逐页核完兵力电报。能在天亮前赶到枢纽正门布防的，只剩前线那几个步兵排。'
        }
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'blaze',
          side: 'left',
          expression: 'shocked',
          mood: 'angry',
          text: '啥？！难道连修理坞角落里压箱底的空坦克，都一台匀不出来了吗？！'
        }
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'ariel',
          side: 'right',
          expression: 'serious',
          mood: 'calm',
          text: '请让先锋步兵先撑住第一轮冲击。至于补援装备……我会提前进机库清点。'
        }
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'blaze',
          side: 'left',
          expression: 'default',
          mood: 'calm',
          text: '爱芮尔，你今天这副冷冰冰的架势……倒真有点像扛过枪的老前辈了。'
        }
      },
      {
        kind: 'prop',
        propId: 'old_hangar_key',
        caption: '列车停稳前一秒，爱芮尔立起身，不声不响将大衣内袋滑出的一枚挂着半截褪色白布条的黄铜旧钥匙按回掌心攥紧。'
      },
      {
        kind: 'narration',
        text: '车门猛然拉开，晨雾中「联合前线大道」的红色警报灯正在急促闪烁。'
      }
    ]
  },
  {
    id: 'interlude_10',
    afterMapId: 'campaign_2_3',
    beforeMapId: 'campaign_2_4',
    title: '白羽之后',
    locationLabel: '绯红总装机库 · 全军临时集结坪',
    timeLabel: '2-3 战后 · 决战前夜',
    backdrop: 'crimson_hangar',
    beats: [
      {
        kind: 'narration',
        text: '白漆涂装的机库停机坪上灯火通明。「白羽传令号」机身上还留着几道焦黑弹痕，四邦伙伴七嘴八舌把一台刚熄火的小战车围得水泄不通。'
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'blaze',
          side: 'left',
          expression: 'serious',
          mood: 'angry',
          text: '哼！爱芮尔，平时连我卷纸筒都要记过，结果你自己把传奇王牌的徽章瞒了整整三年！这笔账拿三壶热红茶都抵不过！'
        }
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'ariel',
          side: 'right',
          expression: 'default',
          mood: 'calm',
          text: '……确实是我失礼在先，布雷兹队长。待会儿机库补给炉煮了大锅蜂蜜红茶，给您双倍烤麦饼配着赔罪。'
        }
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'celine',
          side: 'left',
          expression: 'happy',
          mood: 'excited',
          text: '少来！赔罪哪能用茶打发！等砸掉东边那列臭铁路，我要和你的小车在跑道上正经比一场百米加速——不许开省油外挂！'
        }
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'seven',
          side: 'left',
          expression: 'happy',
          mood: 'smug',
          text: '哈哈，我就说秘书小姐当年在演习录里留的签名眼熟嘛——不瞒各位，我早在自己心里暗暗押了十个筹码赌她必上阵，今晚翻倍回本啰！'
        }
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'claudia',
          side: 'right',
          expression: 'serious',
          mood: 'angry',
          text: '哦？十个筹码是吧？白羽参谋归队首战的机油损耗、白漆补色和赛文先生刚刚自爆的隐形赌资——我已全部录进同盟折旧应收栏。'
        }
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'robin',
          side: 'left',
          expression: 'happy',
          mood: 'smug',
          text: '嘻嘻，难怪「白羽传令号」停在角落灰都不积太厚，某些人半夜偷偷去擦防尘布被我撞见过两次啰！'
        }
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'hilda',
          side: 'right',
          expression: 'happy',
          mood: 'calm',
          text: '……其实早该猜到的。在千折这片风里走过的人，脚步声重不重、怕不怕炮响，骗不过耳朵。你一直走得和文职不一样。'
        }
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'noah',
          side: 'left',
          expression: 'happy',
          mood: 'smug',
          text: '哼，老朽早就说眼熟了吧？当年那套零点三七风偏口诀，这世上也就你跟那位冷冰块能一字不差背下来——年轻人背着包袱躲三年，也够本咯。'
        }
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'dolly',
          side: 'left',
          expression: 'happy',
          mood: 'excited',
          text: '咔哒咔哒！管他当年叫什么！反正现在我们有铁拳、钻头、流星星、雷云、算盘、骰子、铜喇叭、小狐狸，再加上白羽——天塌下来也能钻个洞穿过去！'
        }
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'ariel',
          side: 'right',
          expression: 'happy',
          mood: 'calm',
          text: '……谢谢大家，把后背和前排都分给我。零号大概把三年前那个固执的算式焊进了那台铁道巨兽里——这一次，请各位和我一起替他改写完最后一行。'
        }
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'blaze',
          side: 'left',
          expression: 'happy',
          mood: 'excited',
          text: '废话少说！新参谋、各位伙计，明天日出前检查完所有铆钉——东境终点站见，一个也不许掉队！'
        }
      },
      {
        kind: 'narration',
        text: '铜茶壶冒出的白气在探照灯里散开。铁锤敲击装甲板的叮当声一直响到天边泛白，联合战旗第一次在同一张纸页上整整齐齐升起。'
      }
    ]
  },
  {
    id: 'interlude_epilogue',
    afterMapId: 'campaign_2_4',
    beforeMapId: '',
    title: '干杯',
    locationLabel: '联合指挥大帐 · 庆功长桌',
    timeLabel: '2-4 战后 · 深夜',
    backdrop: 'command_tent',
    beats: [
      {
        kind: 'narration',
        text: '东境铁道尘埃落定，四国旗帜并挂大帐主梁。长桌上摆满烤麦饼、焦糖布丁、柑橘苏打、松果饼与一壶老乌龙。'
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'seven',
          side: 'left',
          expression: 'happy',
          mood: 'smug',
          text: '诸位，今天老子宣布白条大赦一天！赢完这一票，谁还看账本谁就是跟好酒过不去！'
        }
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'claudia',
          side: 'right',
          expression: 'happy',
          mood: 'calm',
          text: '只限今晚十二点前，赛文先生。明早太阳一出来，您那十七张白条的利息照旧按日滚存。'
        }
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'dolly',
          side: 'left',
          expression: 'happy',
          mood: 'excited',
          text: '咔哒！管他利息呢！罗宾快来，我给你留了一大勺焦糖布丁——咱俩用勺子干杯！'
        }
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'robin',
          side: 'right',
          expression: 'happy',
          mood: 'excited',
          text: '好耶！大铁罐头别光顾着啃麦饼，你也过来碰个杯啰——哇，帐篷顶的干草都要被你笑震下来啦！'
        }
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'blaze',
          side: 'left',
          expression: 'happy',
          mood: 'excited',
          text: '哈哈哈！打赢了总算能放开嗓门笑一回！今天就算希尔达拿茶壶敲我头盔，我也不躲！'
        }
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'hilda',
          side: 'right',
          expression: 'happy',
          mood: 'calm',
          text: '……今晚不敲你。铁轨安静下来之后，山风里终于只剩干净的松叶声了。'
        }
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'noah',
          side: 'left',
          expression: 'default',
          mood: 'calm',
          text: '行啦，年轻人们喝完这轮早点歇着。赛琳，明早天亮还得陪我去东岸云层做例行巡航呢。'
        }
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'celine',
          side: 'right',
          expression: 'happy',
          mood: 'smug',
          text: '没问题老爷子！明天飞高空航线我可不降速了——爱芮尔，外头凉，怎么端着茶壶往门外走？'
        }
      },
      {
        kind: 'line',
        line: {
          speakerCo: 'ariel',
          side: 'right',
          expression: 'happy',
          mood: 'calm',
          text: '看你独自在帐篷外守夜，替你带了最后一杯温红茶，新任参谋。今晚的风……挺温柔的，对吧？'
        }
      },
      {
        kind: 'narration',
        text: '两人并肩望向东方地平线。极远处，煤烟辛迪加「烟囱塔」的轮廓仍隐在暗红微光与细长黑烟之后——第一卷《煤烟与白羽》完。'
      }
    ]
  }
];

export function getInterludeBeforeMap(mapId: string): InterludeSpec | null {
  if (mapId.trim().length === 0) {
    return null;
  }
  return INTERLUDES.find((spec) => spec.beforeMapId === mapId) ?? null;
}

export function getInterludeAfterMap(mapId: string): InterludeSpec | null {
  if (mapId.trim().length === 0) {
    return null;
  }
  return INTERLUDES.find((spec) => spec.afterMapId === mapId) ?? null;
}

export function getInterludeById(id: string): InterludeSpec | null {
  if (id.trim().length === 0) {
    return null;
  }
  return INTERLUDES.find((spec) => spec.id === id) ?? null;
}
