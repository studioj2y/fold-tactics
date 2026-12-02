export interface SeededRng {
  /** 返回 [0, 1) 之间的确定性浮点数 */
  next(): number;
  /** 返回 [min, max] 之间的确定性整数（含两端） */
  nextInt(min: number, max: number): number;
  /** 导出当前内部状态以便序列化存档 */
  getState(): number;
}

/**
 * Mulberry32 确定性伪随机数生成器。
 * 用于伤害 Luck 波动、赌徒 CO 转盘与随机天气，确保测试可复现。
 */
export function createRng(seed: number): SeededRng {
  let state = seed >>> 0;

  const next = (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const nextInt = (min: number, max: number): number => {
    if (max < min) {
      throw new RangeError(`Invalid integer range: [${min}, ${max}]`);
    }
    const span = max - min + 1;
    return min + Math.floor(next() * span);
  };

  const getState = (): number => state;

  return { next, nextInt, getState };
}
