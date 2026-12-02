import { VOX_TOKENS as T } from '../paletteTokens';
import { VoxelGrid } from '../voxel';

function paintTrackedBase(
  g: VoxelGrid,
  xLeft: number,
  xRight: number,
  zStart: number,
  zEnd: number,
  trackHeight: number
): void {
  g.fillBox(xLeft, 0, zStart, xLeft + 4, trackHeight - 1, zEnd, T.METAL_0);
  g.fillBox(xRight - 4, 0, zStart, xRight, trackHeight - 1, zEnd, T.METAL_0);
  g.fillBox(xLeft, 1, zStart + 1, xLeft + 4, trackHeight - 2, zEnd - 1, T.METAL_1);
  g.fillBox(xRight - 4, 1, zStart + 1, xRight, trackHeight - 2, zEnd - 1, T.METAL_1);

  // 侧壁清晰负重轮与顶裙边金属光泽，彻底脱离地面影子
  for (let z = zStart + 2; z <= zEnd - 2; z += 4) {
    g.fillBox(xLeft, 1, z, xLeft, 2, z + 1, T.METAL_3);
    g.fillBox(xRight, 1, z, xRight, 2, z + 1, T.METAL_3);
    g.fillBox(xLeft + 1, 0, z, xLeft + 1, 0, z + 1, T.METAL_2);
    g.fillBox(xRight - 1, 0, z, xRight - 1, 0, z + 1, T.METAL_2);
  }
  g.fillBox(
    xLeft,
    trackHeight - 1,
    zStart + 1,
    xLeft + 2,
    trackHeight - 1,
    zEnd - 1,
    T.METAL_2
  );
  g.fillBox(
    xRight - 2,
    trackHeight - 1,
    zStart + 1,
    xRight,
    trackHeight - 1,
    zEnd - 1,
    T.METAL_2
  );
}

// 1. 突击步兵（16×15×16）：宽檐头盔 + 琥珀护目镜 + 长刺刀银步枪 + 背部无线电卷包与天线
function buildInfSoldier(): VoxelGrid {
  const g = new VoxelGrid(16, 15, 16);
  // 双靴
  g.fillBox(4, 0, 6, 6, 3, 9, T.METAL_0);
  g.fillBox(9, 0, 6, 11, 3, 9, T.METAL_0);
  g.fillBox(4, 2, 7, 6, 3, 10, T.METAL_1);
  g.fillBox(9, 2, 7, 11, 3, 10, T.METAL_1);

  // 军服躯干 + 正面黄铜腰带扣
  g.fillBox(4, 4, 6, 11, 7, 10, T.FACTION_1);
  g.fillBox(5, 5, 7, 10, 7, 10, T.FACTION_2);
  g.fillBox(7, 4, 10, 8, 5, 10, T.BRASS_2);

  // 后背（-Z）：黄铜无线电背包 + 奶白行军卷 + 高耸电台天线
  g.fillBox(5, 4, 3, 10, 7, 5, T.BRASS_1);
  g.fillBox(6, 5, 3, 9, 7, 4, T.BRASS_2);
  g.fillBox(5, 8, 3, 10, 9, 5, T.CREAM);
  g.fillBox(5, 9, 3, 5, 14, 3, T.METAL_3);

  // 右手托长步枪（+Z 正前方刺刀突刺）
  g.fillBox(11, 5, 5, 13, 6, 8, T.FACTION_2);
  g.fillBox(12, 5, 5, 12, 6, 7, T.BRASS_1); // 枪托
  g.fillBox(11, 5, 8, 12, 7, 14, T.METAL_3); // 枪管与枪身
  g.fillBox(11, 6, 14, 12, 6, 15, T.CREAM); // 刺刀反光尖端

  // Q 版夸张大头钢盔 + 琥珀护目镜 + 奶白护耳
  g.fillBox(4, 8, 5, 11, 13, 11, T.FACTION_2);
  g.fillBox(3, 10, 4, 12, 12, 12, T.FACTION_2); // 钢盔宽檐
  g.fillBox(5, 13, 5, 10, 14, 10, T.FACTION_3);
  g.fillBox(5, 8, 11, 10, 9, 11, T.GLOW_AMBER); // 护目镜
  g.fillBox(3, 9, 7, 3, 10, 9, T.CREAM); // 左耳罩
  g.fillBox(12, 9, 7, 12, 10, 9, T.CREAM); // 右耳罩
  g.fillBox(7, 11, 12, 8, 12, 12, T.CREAM); // 正面盔徽
  return g;
}

// 2. 重装外骨骼（32×21×32）：液压机甲腿 + 背部双蒸汽压力罐 + 右肩超大火箭筒与奶白弹头
function buildExoBody(): VoxelGrid {
  const g = new VoxelGrid(32, 21, 32);
  // 双机械腿与黄铜膝关节伺服
  g.fillBox(8, 0, 11, 13, 6, 18, T.METAL_1);
  g.fillBox(8, 0, 12, 9, 5, 17, T.METAL_3);
  g.fillBox(8, 3, 18, 13, 4, 19, T.BRASS_2);
  g.mirrorX();

  // 厚装甲胸膛 + 发光反应炉核心
  g.fillBox(8, 7, 10, 23, 15, 20, T.FACTION_1);
  g.fillBox(9, 8, 11, 22, 15, 20, T.FACTION_2);
  g.fillBox(10, 13, 11, 21, 15, 20, T.FACTION_3);
  g.fillBox(14, 10, 20, 17, 12, 21, T.GLOW_AMBER);

  // 左臂重型格斗臂盾
  g.fillBox(5, 8, 13, 8, 14, 22, T.METAL_2);
  g.fillBox(5, 9, 15, 6, 13, 22, T.METAL_3);
  g.fillBox(5, 10, 21, 7, 12, 23, T.BRASS_2);

  // 头部与宽视野琥珀面罩
  g.fillBox(11, 16, 11, 20, 20, 19, T.FACTION_2);
  g.fillBox(12, 19, 12, 19, 20, 18, T.FACTION_3);
  g.fillBox(12, 17, 19, 19, 18, 20, T.GLOW_AMBER);

  // 后背（-Z）：双黄铜蒸汽压力罐 + 奶白减压阀顶盖
  for (const cx of [11, 20]) {
    g.fillCylinderY(cx, 7.5, 8, 17, 2.2, T.BRASS_2);
    g.fillCylinderY(cx, 7.5, 18, 18, 1.8, T.CREAM);
    g.fillBox(cx - 1, 11, 5, cx + 1, 13, 6, T.METAL_0);
  }

  // 右肩扛巨型反装甲火箭炮 + 前奶白大弹头 + 后扩口尾喷
  g.fillBox(22, 13, 7, 27, 17, 25, T.METAL_2);
  g.fillBox(23, 14, 8, 26, 17, 24, T.METAL_3);
  g.fillBox(22, 13, 14, 27, 17, 18, T.FACTION_2);
  g.fillBox(21, 12, 25, 28, 18, 28, T.CREAM);
  g.fillBox(23, 14, 29, 26, 16, 30, T.FACTION_3);
  g.fillBox(21, 12, 4, 28, 18, 7, T.METAL_0);
  g.fillBox(22, 13, 4, 27, 17, 4, T.BRASS_2);
  return g;
}

// 3. 轮式侦察车（32×10 / 32×8）：宽外扩 4 越野胎 + 尖楔奶白条车鼻 + 后置备胎 + 双联重机枪
function buildSctHull(): VoxelGrid {
  const g = new VoxelGrid(32, 10, 32);
  for (const cz of [8, 22]) {
    g.fillBox(4, 0, cz - 3, 8, 5, cz + 3, T.METAL_0);
    g.fillBox(4, 1, cz - 2, 5, 4, cz + 2, T.METAL_1);
    g.fillBox(4, 2, cz - 1, 4, 3, cz + 1, T.METAL_3);
  }
  g.mirrorX();

  // 窄楔形车体 + 尖斜车鼻
  g.fillBox(9, 2, 5, 22, 6, 18, T.FACTION_1);
  g.fillBox(10, 3, 6, 21, 6, 18, T.FACTION_2);
  g.fillBox(11, 2, 19, 20, 5, 24, T.FACTION_2);
  g.fillBox(13, 2, 25, 18, 4, 29, T.FACTION_3);
  g.fillBox(15, 5, 18, 16, 5, 28, T.CREAM); // 奶白引擎盖导引条
  g.fillBox(10, 7, 9, 21, 9, 16, T.FACTION_3); // 座舱顶架
  g.fillBox(11, 6, 16, 20, 7, 17, T.GLOW_AMBER); // 观察窗

  // 前灯 + 保险杠
  g.fillBox(13, 2, 29, 18, 3, 30, T.METAL_2);
  g.set(13, 3, 29, T.GLOW_AMBER);
  g.set(18, 3, 29, T.GLOW_AMBER);

  // 后部（-Z）：外挂越野备胎 + 黄铜固定架
  g.fillBox(12, 3, 3, 19, 8, 5, T.METAL_0);
  g.fillBox(14, 4, 2, 17, 7, 3, T.METAL_3);
  g.fillBox(15, 5, 2, 16, 6, 2, T.BRASS_2);
  return g;
}

function buildSctTurret(): VoxelGrid {
  const g = new VoxelGrid(32, 8, 32);
  g.fillBox(12, 0, 12, 19, 4, 18, T.FACTION_3);
  g.fillBox(13, 4, 13, 18, 5, 16, T.CREAM);
  // 后方黄铜弹箱
  g.fillBox(12, 1, 9, 19, 4, 12, T.BRASS_1);
  // 前方双联长银重机枪
  g.fillBox(12, 2, 18, 13, 3, 29, T.METAL_3);
  g.fillBox(18, 2, 18, 19, 3, 29, T.METAL_3);
  g.fillBox(12, 2, 28, 13, 3, 29, T.BRASS_2);
  g.fillBox(18, 2, 28, 19, 3, 29, T.BRASS_2);
  return g;
}

// 4. 装甲补给车（32×17 / 32×6）：平头驾驶室 + 大型凸肋奶白帆布方篷 + 后方暗铁双扇尾门 + 车顶吊臂
function buildSupHull(): VoxelGrid {
  const g = new VoxelGrid(32, 17, 32);
  paintTrackedBase(g, 6, 25, 6, 25, 4);

  // 前部平头装甲驾驶室
  g.fillBox(9, 4, 20, 22, 12, 27, T.FACTION_1);
  g.fillBox(9, 5, 21, 22, 13, 27, T.FACTION_2);
  g.fillBox(10, 13, 21, 21, 14, 26, T.FACTION_3);
  g.fillBox(10, 7, 27, 21, 10, 27, T.GLOW_AMBER);
  g.fillBox(9, 4, 27, 22, 5, 28, T.METAL_2);

  // 后半部超大奶白帆布方篷 + 立面加劲筋 + 顶部阵营辨识条纹
  g.fillBox(8, 4, 4, 23, 14, 19, T.STONE_2);
  g.fillBox(8, 5, 4, 23, 15, 19, T.CREAM);
  for (const zRib of [6, 11, 16]) {
    g.fillBox(8, 6, zRib, 23, 15, zRib, T.STONE_1);
  }
  g.fillBox(10, 16, 5, 21, 16, 18, T.CREAM);
  g.fillBox(14, 16, 5, 17, 16, 18, T.FACTION_2);

  // 后尾门（-Z）：深色金属双扇门 + 黄铜锁扣与踏板
  g.fillBox(10, 5, 4, 21, 12, 4, T.METAL_1);
  g.fillBox(15, 5, 4, 16, 12, 4, T.METAL_0);
  g.fillBox(13, 8, 3, 18, 9, 4, T.BRASS_2);
  g.fillBox(9, 3, 3, 22, 4, 4, T.METAL_2);
  return g;
}

function buildSupTurret(): VoxelGrid {
  const g = new VoxelGrid(32, 6, 32);
  g.fillBox(13, 0, 12, 18, 2, 17, T.METAL_2);
  g.fillBox(15, 2, 13, 16, 3, 23, T.BRASS_2);
  g.fillBox(15, 3, 21, 16, 5, 23, T.GLOW_AMBER);
  return g;
}

// 5. 轻型巡洋坦（32×10 / 32×10）：斜首下 + 双前大灯 + 后方双铁烟囱与栅格 + 大圆炮塔配奶白尾带与炮口制退器
function buildLtHull(): VoxelGrid {
  const g = new VoxelGrid(32, 10, 32);
  paintTrackedBase(g, 5, 26, 5, 26, 4);

  // 主体车体
  g.fillBox(8, 4, 6, 23, 7, 25, T.FACTION_1);
  g.fillBox(8, 5, 7, 23, 8, 24, T.FACTION_2);
  g.fillBox(10, 8, 9, 21, 9, 21, T.FACTION_3);

  // 正前（+Z）斜装甲首下 + 双发光前大灯 + 牵引环
  g.fillBox(10, 4, 25, 21, 6, 27, T.FACTION_2);
  g.fillBox(11, 6, 24, 20, 7, 26, T.FACTION_3);
  g.fillBox(9, 5, 27, 10, 6, 27, T.GLOW_AMBER);
  g.fillBox(21, 5, 27, 22, 6, 27, T.GLOW_AMBER);
  g.fillBox(12, 4, 27, 13, 4, 28, T.CREAM);
  g.fillBox(18, 4, 27, 19, 4, 28, T.CREAM);

  // 正后（-Z）：黄铜百叶散热格栅 + 双立式排气管
  g.fillBox(11, 5, 5, 20, 7, 6, T.BRASS_1);
  g.fillBox(9, 5, 3, 11, 9, 5, T.METAL_0);
  g.fillBox(20, 5, 3, 22, 9, 5, T.METAL_0);
  g.fillBox(9, 9, 3, 11, 9, 5, T.BRASS_2);
  g.fillBox(20, 9, 3, 22, 9, 5, T.BRASS_2);
  return g;
}

function buildLtTurret(): VoxelGrid {
  const g = new VoxelGrid(32, 10, 32);
  // 夸张大圆炮塔 (r=6.8)
  g.fillCylinderY(15.5, 15.5, 0, 4, 6.8, T.FACTION_2);
  g.fillCylinderY(15.5, 15.5, 4, 6, 5.8, T.FACTION_3);
  // 炮塔后部尾舱 + 奶白识别尾带 + 鞭状电台天线
  g.fillBox(11, 1, 6, 20, 5, 10, T.FACTION_1);
  g.fillBox(11, 3, 6, 20, 4, 9, T.CREAM);
  g.fillBox(11, 5, 7, 11, 9, 7, T.METAL_3);

  // 顶部奶白车长指挥塔盖
  g.fillCylinderY(15.5, 14.5, 6, 7, 2.4, T.CREAM);

  // 前向（+Z）4px 粗银钢主炮 + 奶白大炮口制退器 + 同轴机枪
  g.fillBox(14, 1, 18, 17, 4, 29, T.METAL_3);
  g.fillBox(13, 0, 28, 18, 5, 31, T.CREAM);
  g.fillBox(18, 2, 20, 19, 3, 25, T.BRASS_2);
  return g;
}

// 6. 涡轮气垫坦（32×10 / 32×8）：大椭圆飞碟气垫围裙（奶白防撞腰带）+ 双尾涵道风扇 + 双叉电磁轨炮
function buildHovHull(): VoxelGrid {
  const g = new VoxelGrid(32, 10, 32);
  for (let y = 0; y <= 3; y++) {
    const col = y === 2 ? T.CREAM : T.METAL_0;
    for (let z = 3; z <= 28; z++) {
      for (let x = 3; x <= 28; x++) {
        const nx = (x - 15.5) / 11.8;
        const nz = (z - 15.5) / 12.2;
        if (nx * nx + nz * nz <= 1.0) {
          g.set(x, y, z, col);
        }
      }
    }
  }
  // 流线阵营主甲板 + 船首导航灯
  g.fillEllipsoid(15.5, 5.5, 15.5, 8.6, 2.8, 9.5, T.FACTION_2);
  g.fillBox(11, 6, 10, 20, 8, 21, T.FACTION_3);
  g.fillBox(13, 4, 26, 18, 5, 27, T.GLOW_AMBER);

  // 后部（-Z）：双大型黄铜高涵道风扇环 + 发光尾喷核心
  for (const cx of [10, 21]) {
    g.fillCylinderZ(cx, 6.5, 4, 8, 3.0, T.BRASS_2);
    g.fillCylinderZ(cx, 6.5, 3, 4, 1.8, T.METAL_0);
    g.fillBox(cx - 1, 6, 3, cx + 1, 7, 3, T.GLOW_AMBER);
  }
  return g;
}

function buildHovTurret(): VoxelGrid {
  const g = new VoxelGrid(32, 8, 32);
  g.fillBox(10, 0, 10, 21, 4, 19, T.FACTION_2);
  g.fillBox(11, 4, 11, 20, 6, 18, T.FACTION_3);
  g.fillBox(12, 1, 8, 19, 3, 10, T.CREAM);
  // 双叉长电磁滑膛导轨 + 内嵌加速光芯
  g.fillBox(11, 1, 18, 13, 3, 30, T.METAL_3);
  g.fillBox(18, 1, 18, 20, 3, 30, T.METAL_3);
  g.fillBox(11, 1, 28, 13, 3, 30, T.CREAM);
  g.fillBox(18, 1, 28, 20, 3, 30, T.CREAM);
  g.fillBox(14, 1, 18, 17, 3, 26, T.GLOW_AMBER);
  return g;
}

// 7. 四足步行机甲（32×15 / 32×14）：大跨度 X 蜘蛛四足 + 宽视野琥珀眼罩 + 双侧重炮 + 后方铜质能量核心
function buildWlkHull(): VoxelGrid {
  const g = new VoxelGrid(32, 15, 32);
  const corners: ReadonlyArray<readonly [number, number]> = [
    [3, 3],
    [3, 28]
  ];
  for (const [fx, fz] of corners) {
    const dirZ = fz < 16 ? 1 : -1;
    // 外延大脚掌
    g.fillBox(fx, 0, fz, fx + 3, 2, fz + dirZ * 3, T.METAL_1);
    g.fillBox(fx, 0, fz, fx + 2, 2, fz + dirZ * 2, T.METAL_3);
    // 外拱黄铜液压膝
    g.fillBox(fx + 2, 3, fz + dirZ * 2, fx + 5, 8, fz + dirZ * 4, T.BRASS_2);
    // 装甲大腿连向高悬骨盆
    g.fillBox(fx + 4, 8, fz + dirZ * 3, 11, 11, fz + dirZ * 6, T.FACTION_1);
  }
  g.mirrorX();

  // 高悬中央旋转盆座（底部空出明显十字透视空隙）
  g.fillCylinderY(15.5, 15.5, 8, 14, 5.8, T.FACTION_2);
  g.fillCylinderY(15.5, 15.5, 12, 14, 4.6, T.METAL_3);
  return g;
}

function buildWlkTurret(): VoxelGrid {
  const g = new VoxelGrid(32, 14, 32);
  g.fillEllipsoid(15.5, 6.0, 15.5, 7.2, 5.8, 7.2, T.FACTION_2);
  g.fillEllipsoid(15.5, 7.5, 15.5, 6.0, 4.8, 6.0, T.FACTION_3);
  // 正前（+Z）：宽幅单眼琥珀面罩
  g.fillBox(11, 5, 22, 20, 7, 23, T.GLOW_AMBER);
  // 后方（-Z）：双黄铜斜排热片 + 奶白背甲铭牌
  g.fillBox(11, 3, 7, 14, 8, 9, T.BRASS_2);
  g.fillBox(17, 3, 7, 20, 8, 9, T.BRASS_2);
  g.fillBox(13, 8, 8, 18, 10, 10, T.CREAM);
  // 左右双侧重型加农炮 + 奶白制退器
  for (const cx of [6, 23]) {
    g.fillBox(cx, 3, 13, cx + 2, 7, 19, T.BRASS_2);
    g.fillBox(cx, 3, 19, cx + 2, 6, 29, T.METAL_3);
    g.fillBox(cx, 3, 28, cx + 2, 6, 30, T.CREAM);
  }
  return g;
}

// 8. 末日巨像（44×17 / 44×14）：巨型银白前推土铲 + 双宽履带 + 后置四高烟囱 + 三联重臼炮堡垒塔
function buildLevHull(): VoxelGrid {
  const g = new VoxelGrid(44, 17, 44);
  g.fillBox(5, 0, 6, 13, 6, 35, T.METAL_0);
  g.fillBox(5, 1, 7, 12, 5, 34, T.METAL_1);
  for (let z = 7; z <= 34; z += 3) {
    g.fillBox(5, 0, z, 5, 2, z + 1, T.METAL_3);
    g.fillBox(5, 5, z, 6, 6, z + 1, T.METAL_2);
  }
  g.mirrorX();

  // 厚重堡垒主车体
  g.fillBox(10, 4, 6, 33, 11, 35, T.FACTION_1);
  g.fillBox(9, 5, 7, 34, 12, 34, T.FACTION_2);
  g.fillBox(11, 12, 9, 32, 15, 30, T.FACTION_3);

  // 正前（+Z）：巨型曲面银白攻城推土铲 + 黄铜破障齿
  g.fillBox(5, 1, 36, 38, 7, 40, T.METAL_3);
  g.fillBox(6, 2, 39, 37, 6, 41, T.CREAM);
  g.fillBox(7, 7, 36, 36, 9, 39, T.BRASS_2);
  for (let x = 7; x <= 35; x += 6) {
    g.fillBox(x, 1, 41, x + 2, 3, 42, T.BRASS_2);
  }
  g.fillBox(12, 8, 35, 15, 10, 35, T.GLOW_AMBER);
  g.fillBox(28, 8, 35, 31, 10, 35, T.GLOW_AMBER);

  // 后部（-Z）：四座高耸动力烟囱 + 黄铜环箍 + 炉火核心
  for (const x of [12, 17, 25, 30]) {
    g.fillBox(x, 8, 3, x + 2, 16, 6, T.METAL_0);
    g.fillBox(x, 15, 3, x + 2, 16, 6, T.BRASS_2);
  }
  g.fillBox(15, 7, 5, 28, 9, 6, T.GLOW_AMBER);
  return g;
}

function buildLevTurret(): VoxelGrid {
  const g = new VoxelGrid(44, 14, 44);
  g.fillBox(11, 0, 10, 32, 8, 27, T.FACTION_2);
  g.fillBox(12, 5, 11, 31, 10, 26, T.FACTION_3);
  // 顶部指挥观察塔 + 琥珀皇冠灯
  g.fillBox(18, 10, 13, 25, 12, 20, T.CREAM);
  g.fillBox(20, 12, 15, 23, 13, 18, T.GLOW_AMBER);
  // 后方弹药尾舱（奶白条带）
  g.fillBox(13, 2, 7, 30, 6, 10, T.CREAM);

  // 前方三门巨粗银钢攻城臼炮 + 奶白炮口环
  for (const xStart of [13, 20, 27]) {
    g.fillBox(xStart, 2, 26, xStart + 3, 6, 40, T.METAL_3);
    g.fillBox(xStart, 2, 38, xStart + 3, 6, 41, T.CREAM);
    g.fillBox(xStart, 3, 35, xStart + 3, 5, 36, T.BRASS_2);
  }
  return g;
}

// 9. 自行榴弹炮（32×9 / 32×19）：低矮履带底盘 + 后部大型银钢驻锄 + 45° 仰天 5px 粗巨炮 + 外露黄铜炮尾闭锁器
function buildHowHull(): VoxelGrid {
  const g = new VoxelGrid(32, 9, 32);
  paintTrackedBase(g, 6, 25, 7, 25, 4);
  g.fillBox(9, 4, 8, 22, 6, 25, T.FACTION_2);
  g.fillBox(10, 6, 17, 21, 8, 25, T.FACTION_3);
  g.fillBox(12, 6, 25, 19, 7, 25, T.GLOW_AMBER);

  // 后部（-Z）：粗壮双银钢驻锄插地锚
  g.fillBox(8, 0, 2, 12, 5, 8, T.METAL_3);
  g.fillBox(19, 0, 2, 23, 5, 8, T.METAL_3);
  g.fillBox(9, 3, 4, 11, 5, 7, T.BRASS_2);
  g.fillBox(20, 3, 4, 22, 5, 7, T.BRASS_2);
  return g;
}

function buildHowTurret(): VoxelGrid {
  const g = new VoxelGrid(32, 19, 32);
  // 炮盾
  g.fillBox(9, 0, 12, 22, 8, 16, T.FACTION_2);
  g.fillBox(10, 6, 13, 21, 9, 15, T.FACTION_3);
  // 后方（-Z）黄铜炮尾闭锁机构与奶白复进机筒
  g.fillBox(13, 1, 7, 18, 5, 12, T.BRASS_2);
  g.fillBox(11, 4, 8, 12, 6, 13, T.CREAM);
  g.fillBox(19, 4, 8, 20, 6, 13, T.CREAM);

  // 45° 仰天 5px 巨粗银钢炮管（贯穿向上至顶部 + 前奶白制退环）
  for (let step = 0; step <= 14; step++) {
    const z = 12 + step;
    const y = 2 + step;
    const col = step >= 12 ? T.CREAM : step >= 10 ? T.BRASS_2 : T.METAL_3;
    g.fillBox(13, y, z, 18, y + 3, z + 1, col);
  }
  return g;
}

// 10. 蒸汽火箭车（32×10 / 32×15）：6 轮卡车前驾驶室 + 倾斜蜂巢发射箱露出 6 枚 3×3 奶白大弹头 + 后 6 个黑铁喷焰孔
function buildKatHull(): VoxelGrid {
  const g = new VoxelGrid(32, 10, 32);
  for (const cz of [7, 15, 24]) {
    g.fillBox(5, 0, cz - 2, 9, 4, cz + 2, T.METAL_0);
    g.fillBox(5, 1, cz - 1, 5, 3, cz + 1, T.METAL_3);
  }
  g.mirrorX();

  // 底盘大梁与后驻腿
  g.fillBox(9, 3, 5, 22, 5, 26, T.FACTION_1);
  g.fillBox(7, 2, 4, 9, 4, 6, T.BRASS_2);
  g.fillBox(22, 2, 4, 24, 4, 6, T.BRASS_2);

  // 前向（+Z）平头装甲卡车驾驶室
  g.fillBox(9, 5, 20, 22, 8, 28, T.FACTION_2);
  g.fillBox(10, 8, 20, 21, 9, 27, T.FACTION_3);
  g.fillBox(10, 6, 28, 21, 7, 28, T.GLOW_AMBER);
  g.fillBox(9, 3, 28, 22, 4, 29, T.CREAM);
  return g;
}

function buildKatTurret(): VoxelGrid {
  const g = new VoxelGrid(32, 15, 32);
  // 仰起蜂巢火箭舱主体
  g.fillBox(7, 0, 6, 24, 9, 20, T.FACTION_2);
  g.fillBox(7, 6, 8, 24, 13, 21, T.FACTION_3);
  g.fillBox(6, 4, 7, 6, 13, 20, T.METAL_2);
  g.fillBox(25, 4, 7, 25, 13, 20, T.METAL_2);

  // 顶部奶白双滑轨条
  g.fillBox(9, 14, 9, 11, 14, 19, T.CREAM);
  g.fillBox(20, 14, 9, 22, 14, 19, T.CREAM);

  // 前部（+Z）6 枚 3×3 超醒目奶白火箭弹头 + 铜弹尖，后部（-Z）对应 6 个暗钢喷射口
  for (const x of [8, 14, 20]) {
    g.fillBox(x, 3, 19, x + 2, 5, 22, T.CREAM);
    g.set(x + 1, 4, 23, T.BRASS_2);
    g.fillBox(x, 9, 20, x + 2, 11, 23, T.CREAM);
    g.set(x + 1, 10, 24, T.BRASS_2);

    g.fillBox(x, 2, 5, x + 2, 4, 6, T.METAL_0);
    g.fillBox(x, 7, 5, x + 2, 9, 6, T.METAL_0);
  }
  g.fillBox(7, 1, 5, 24, 1, 5, T.BRASS_2);
  return g;
}

// 11. 四联高射炮（32×10 / 32×15）：4 根银铜高射炮 + 炮塔后方标志性大型奶白抛物面雷达碗
function buildFlkHull(): VoxelGrid {
  const g = new VoxelGrid(32, 10, 32);
  paintTrackedBase(g, 5, 26, 5, 26, 4);
  g.fillBox(8, 4, 7, 23, 7, 24, T.FACTION_2);
  g.fillBox(9, 7, 9, 22, 9, 22, T.FACTION_3);
  g.fillBox(10, 5, 24, 11, 6, 24, T.GLOW_AMBER);
  g.fillBox(20, 5, 24, 21, 6, 24, T.GLOW_AMBER);
  g.fillBox(11, 5, 6, 20, 7, 7, T.BRASS_1);
  return g;
}

function buildFlkTurret(): VoxelGrid {
  const g = new VoxelGrid(32, 15, 32);
  g.fillCylinderY(15.5, 15.5, 0, 4, 6.2, T.FACTION_2);
  g.fillBox(9, 4, 12, 22, 6, 18, T.FACTION_3);

  // 后方（-Z）：大型奶白抛物面雷达碗 + 中央发光馈源器
  g.fillBox(10, 5, 7, 21, 12, 9, T.CREAM);
  g.fillBox(11, 6, 5, 20, 11, 6, T.METAL_2);
  g.fillBox(15, 8, 9, 16, 9, 11, T.BRASS_2);
  g.fillBox(15, 8, 10, 16, 9, 10, T.GLOW_AMBER);

  // 前方（+Z）：四联仰角高射炮管
  for (const x of [10, 14, 17, 21]) {
    for (let step = 0; step <= 9; step++) {
      const z = 17 + step;
      const y = 3 + Math.round(step * 0.9);
      g.fillBox(x, y, z, x, y + 1, z, step >= 7 ? T.BRASS_2 : T.METAL_3);
    }
  }
  return g;
}

// 12. 双旋翼炮艇（32×14 / 32×3）：纵列双座琥珀舱盖 + 机腹转管炮 + 奶白导弹荚 + 双垂尾翼 + 28px 大十字旋翼
function buildGunHull(): VoxelGrid {
  const g = new VoxelGrid(32, 14, 32);
  // 机身主体
  g.fillBox(12, 3, 5, 19, 8, 24, T.FACTION_2);
  g.fillBox(13, 8, 8, 18, 9, 21, T.FACTION_3);
  // 纵列琥珀座舱罩 + 机首银钢转管机炮
  g.fillBox(13, 5, 21, 18, 8, 28, T.GLOW_AMBER);
  g.fillBox(14, 1, 24, 17, 3, 30, T.METAL_3);
  g.fillBox(15, 2, 29, 16, 2, 30, T.BRASS_2);

  // 宽大短翼 + 翼下双奶白火箭巢挂架
  g.fillBox(4, 6, 12, 27, 7, 17, T.FACTION_3);
  g.fillBox(5, 3, 12, 8, 5, 20, T.CREAM);
  g.fillBox(23, 3, 12, 26, 5, 20, T.CREAM);
  g.fillBox(6, 4, 20, 7, 4, 21, T.BRASS_2);
  g.fillBox(24, 4, 20, 25, 4, 21, T.BRASS_2);

  // 细长尾梁 + 双外斜高垂尾翼（-Z 后向明显锚点）+ 双黄铜涡轴排气筒
  g.fillBox(14, 5, 2, 17, 7, 6, T.FACTION_1);
  g.fillBox(10, 7, 2, 11, 12, 5, T.FACTION_3);
  g.fillBox(20, 7, 2, 21, 12, 5, T.FACTION_3);
  g.fillBox(10, 11, 2, 11, 12, 4, T.CREAM);
  g.fillBox(20, 11, 2, 21, 12, 4, T.CREAM);
  g.fillBox(11, 7, 8, 13, 9, 11, T.BRASS_2);
  g.fillBox(18, 7, 8, 20, 9, 11, T.BRASS_2);

  // 前后双旋翼主轴桅
  g.fillBox(15, 9, 10, 16, 12, 11, T.BRASS_2);
  g.fillBox(15, 9, 20, 16, 12, 21, T.BRASS_2);
  return g;
}

function buildGunRotor(): VoxelGrid {
  const g = new VoxelGrid(32, 3, 32);
  g.fillBox(14, 0, 14, 17, 2, 17, T.BRASS_2);
  // 28px 宽十字重型四叶旋翼 + 奶白警示翼尖
  g.fillBox(2, 1, 15, 29, 1, 16, T.METAL_3);
  g.fillBox(15, 1, 2, 16, 1, 29, T.METAL_3);
  g.fillBox(2, 1, 15, 4, 1, 16, T.CREAM);
  g.fillBox(27, 1, 15, 29, 1, 16, T.CREAM);
  g.fillBox(15, 1, 2, 16, 1, 4, T.CREAM);
  g.fillBox(15, 1, 27, 16, 1, 29, T.CREAM);
  return g;
}

export function buildAllUnitModels(): Record<string, VoxelGrid> {
  return {
    unit_INF_soldier: buildInfSoldier(),
    unit_EXO_body: buildExoBody(),
    unit_SCT_hull: buildSctHull(),
    unit_SCT_turret: buildSctTurret(),
    unit_SUP_hull: buildSupHull(),
    unit_SUP_turret: buildSupTurret(),
    unit_LT_hull: buildLtHull(),
    unit_LT_turret: buildLtTurret(),
    unit_HOV_hull: buildHovHull(),
    unit_HOV_turret: buildHovTurret(),
    unit_WLK_hull: buildWlkHull(),
    unit_WLK_turret: buildWlkTurret(),
    unit_LEV_hull: buildLevHull(),
    unit_LEV_turret: buildLevTurret(),
    unit_HOW_hull: buildHowHull(),
    unit_HOW_turret: buildHowTurret(),
    unit_KAT_hull: buildKatHull(),
    unit_KAT_turret: buildKatTurret(),
    unit_FLK_hull: buildFlkHull(),
    unit_FLK_turret: buildFlkTurret(),
    unit_GUN_hull: buildGunHull(),
    unit_GUN_rotor: buildGunRotor()
  };
}
