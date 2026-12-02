import { PAPER_PALETTE } from '../render/palette';

interface PlaqueLetterSpec {
  readonly ch: string;
  readonly cx: number;
  readonly cy: number;
  readonly rotDeg: number;
  readonly accent: string;
}

const TITLE_PLAQUES: readonly PlaqueLetterSpec[] = [
  { ch: '折', cx: 196, cy: 118, rotDeg: -3.6, accent: PAPER_PALETTE.factions.crimson[1] },
  { ch: '页', cx: 318, cy: 111, rotDeg: 1.8, accent: PAPER_PALETTE.factions.azure[1] },
  { ch: '战', cx: 442, cy: 112, rotDeg: -1.8, accent: PAPER_PALETTE.factions.amber[1] },
  { ch: '记', cx: 564, cy: 119, rotDeg: 3.4, accent: PAPER_PALETTE.factions.verdant[1] }
];

export function WelcomeEmblem() {
  return (
    <div class="welcome-emblem-wrap" data-testid="welcome-emblem">
      <svg
        class="welcome-emblem-svg"
        viewBox="0 0 760 236"
        role="img"
        aria-label="折页战记 Foldout Tactics"
      >
        <defs>
          <filter id="fold-drop" x="-8%" y="-10%" width="116%" height="126%">
            <feDropShadow
              dx="0"
              dy="6"
              stdDeviation="5"
              flood-color={PAPER_PALETTE.ink}
              flood-opacity="0.30"
            />
          </filter>
        </defs>

        {/* 底层牛皮纸折翼与六角战棋徽饰 */}
        <g filter="url(#fold-drop)">
          {/* 左右燕尾折叠绶带 */}
          <polygon
            points="44,90 144,82 144,146 44,154 74,122"
            fill={PAPER_PALETTE.kraft}
            stroke={PAPER_PALETTE.ink}
            stroke-width="2.5"
            stroke-linejoin="round"
          />
          <polygon
            points="716,90 616,82 616,146 716,154 686,122"
            fill={PAPER_PALETTE.kraft}
            stroke={PAPER_PALETTE.ink}
            stroke-width="2.5"
            stroke-linejoin="round"
          />
          {/* 折翼暗折三角折面 */}
          <polygon points="118,84 146,82 146,146 118,138" fill={PAPER_PALETTE.kraftDeep} />
          <polygon points="642,84 614,82 614,146 642,138" fill={PAPER_PALETTE.kraftDeep} />
          {/* 缝线虚线与黄铜铆钉 */}
          <line
            x1="78"
            y1="122"
            x2="132"
            y2="116"
            stroke={PAPER_PALETTE.inkSoft}
            stroke-width="2"
            stroke-dasharray="5 4"
          />
          <line
            x1="682"
            y1="122"
            x2="628"
            y2="116"
            stroke={PAPER_PALETTE.inkSoft}
            stroke-width="2"
            stroke-dasharray="5 4"
          />
          <circle
            cx="96"
            cy="120"
            r="5.2"
            fill={PAPER_PALETTE.factions.amber[1]}
            stroke={PAPER_PALETTE.ink}
            stroke-width="1.8"
          />
          <circle
            cx="664"
            cy="120"
            r="5.2"
            fill={PAPER_PALETTE.factions.amber[1]}
            stroke={PAPER_PALETTE.ink}
            stroke-width="1.8"
          />

          {/* 后衬象牙硬纸中脊背板（模拟摊开立体书腰封） */}
          <polygon
            points="126,64 380,54 634,64 624,174 380,184 136,174"
            fill={PAPER_PALETTE.creamAlt}
            stroke={PAPER_PALETTE.ink}
            stroke-width="3"
            stroke-linejoin="round"
          />
          <line
            x1="380"
            y1="56"
            x2="380"
            y2="182"
            stroke={PAPER_PALETTE.kraftDeep}
            stroke-width="2"
            stroke-dasharray="6 4"
          />
        </g>

        {/* 四枚错落模切卡纸大字牌：「折」「页」「战」「记」 */}
        {TITLE_PLAQUES.map((item) => (
          <g
            key={item.ch}
            transform={`translate(${item.cx}, ${item.cy}) rotate(${item.rotDeg})`}
          >
            {/* 3D 厚纸板侧底挤出层 */}
            <rect
              x="-48"
              y="-50"
              width="102"
              height="112"
              rx="10"
              fill={PAPER_PALETTE.ink}
            />
            <rect
              x="-50"
              y="-53"
              width="102"
              height="112"
              rx="10"
              fill={PAPER_PALETTE.kraftDeep}
              stroke={PAPER_PALETTE.ink}
              stroke-width="2.5"
            />
            {/* 4mm 象牙白模切卡纸外框 */}
            <rect
              x="-54"
              y="-58"
              width="102"
              height="112"
              rx="10"
              fill={PAPER_PALETTE.ivory}
              stroke={PAPER_PALETTE.ink}
              stroke-width="3"
            />
            {/* 对角线纸张折面双色调 */}
            <polygon points="-46,-50 40,-50 -46,46" fill={PAPER_PALETTE.ivory} />
            <polygon points="40,-50 40,46 -46,46" fill={PAPER_PALETTE.cream} />
            <line
              x1="-45"
              y1="45"
              x2="39"
              y2="-49"
              stroke={PAPER_PALETTE.kraft}
              stroke-width="1.5"
              stroke-dasharray="4 4"
              opacity="0.7"
            />
            {/* 四国阵营和纸色带角标 */}
            <polygon points="-50,-54 -22,-54 -50,-26" fill={item.accent} />
            <rect
              x="-48"
              y="-52"
              width="90"
              height="100"
              rx="6"
              fill="none"
              stroke={PAPER_PALETTE.kraftDeep}
              stroke-width="1.2"
              stroke-dasharray="5 3"
            />
            {/* 超粗立体楷黑主字 */}
            <text
              x="-3"
              y="24"
              text-anchor="middle"
              font-size="70"
              font-weight="900"
              font-family="'Microsoft YaHei', 'PingFang SC', 'SimHei', sans-serif"
              fill={PAPER_PALETTE.ink}
              stroke={PAPER_PALETTE.ivory}
              stroke-width="4"
              paint-order="stroke fill"
            >
              {item.ch}
            </text>
          </g>
        ))}

        {/* 顶部斜盖朱砂红橡胶火漆印条：FOLDOUT TACTICS */}
        <g transform="translate(380, 32) rotate(-2.4)">
          <rect
            x="-138"
            y="-17"
            width="278"
            height="36"
            rx="4"
            fill={PAPER_PALETTE.ink}
            transform="translate(3, 4)"
          />
          <rect
            x="-139"
            y="-18"
            width="278"
            height="36"
            rx="4"
            fill={PAPER_PALETTE.stampRed}
            stroke={PAPER_PALETTE.ink}
            stroke-width="2.5"
          />
          <rect
            x="-133"
            y="-13"
            width="266"
            height="26"
            rx="2"
            fill="none"
            stroke={PAPER_PALETTE.ivory}
            stroke-width="1.2"
            stroke-dasharray="4 3"
            opacity="0.85"
          />
          <text
            x="0"
            y="6"
            text-anchor="middle"
            font-size="17.5"
            font-weight="900"
            letter-spacing="4.2"
            font-family="'Segoe UI', 'PingFang SC', sans-serif"
            fill={PAPER_PALETTE.ivory}
          >
            FOLDOUT TACTICS
          </text>
        </g>

        {/* 下缘象牙折角副标条 */}
        <g transform="translate(380, 200)">
          <polygon
            points="-174,-16 174,-16 160,18 -160,18"
            fill={PAPER_PALETTE.ink}
            transform="translate(2, 3)"
          />
          <polygon
            points="-174,-16 174,-16 160,18 -160,18"
            fill={PAPER_PALETTE.ivory}
            stroke={PAPER_PALETTE.ink}
            stroke-width="2.2"
            stroke-linejoin="round"
          />
          <polygon points="-154,1 -148,-4 -142,1 -148,6" fill={PAPER_PALETTE.stampRed} />
          <polygon points="142,1 148,-4 154,1 148,6" fill={PAPER_PALETTE.stampRed} />
          <text
            x="0"
            y="7"
            text-anchor="middle"
            font-size="16"
            font-weight="800"
            letter-spacing="4.5"
            font-family="'PingFang SC', 'Microsoft YaHei', sans-serif"
            fill={PAPER_PALETTE.ink}
          >
            微距纸艺六角战棋
          </text>
        </g>
      </svg>
    </div>
  );
}
