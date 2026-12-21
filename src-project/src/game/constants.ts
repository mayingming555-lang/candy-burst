export const CANDY_R = 0.325;
export const COLS = 9;
export const HEX_X = CANDY_R * 2.04;
export const HEX_Y = CANDY_R * Math.sqrt(3) * 1.02;

export const WALL_X = 4.02;
export const CEILING_Y = 7.08;
export const GRID_TOP = 6.28;
export const CANNON_X = 0;
export const CANNON_Y = -5.42;
export const PREVIEW_X = 1.42;
export const PREVIEW_Y = -5.58;
export const SLOT_Y = -6.92;
export const SLOT_CATCH_Y = -6.42;
export const FLOOR_Y = -7.48;
export const PEG_R = 0.145;

export const RAINBOW = 6;
export const BOMB = 7;

export const SLOT_MULT = [1, 2, 5, 10, 5, 2, 1] as const;

export const CANDY_COLORS = [
  { name: "草莓", hex: 0xff2d5a, deep: 0x8e1234, glow: 0xff7a9a, stripe: 0xffd0dc },
  { name: "蜜橘", hex: 0xff8c22, deep: 0xa84800, glow: 0xffc078, stripe: 0xffe2b8 },
  { name: "柠檬", hex: 0xffd84a, deep: 0xb88600, glow: 0xfff0a8, stripe: 0xfff6cc },
  { name: "青苹", hex: 0x2adfa4, deep: 0x0b7a58, glow: 0x9dffd4, stripe: 0xd8fff0 },
  { name: "蓝莓", hex: 0x2eb6ff, deep: 0x0a5a9e, glow: 0x9adcff, stripe: 0xd6f2ff },
  { name: "葡萄", hex: 0xb44dff, deep: 0x6418a8, glow: 0xddb0ff, stripe: 0xf0dcff },
] as const;

export const BEST_KEY = "candy-burst-3d-best";

export type Phase = "title" | "aim" | "fly" | "resolve" | "win" | "lose";

export function colsInRow(row: number): number {
  return row % 2 === 0 ? COLS : COLS - 1;
}

export function cellPos(col: number, row: number): { x: number; y: number } {
  const odd = row % 2 === 1;
  const width = (COLS - 1) * HEX_X;
  const x0 = -width / 2 + (odd ? HEX_X * 0.5 : 0);
  return {
    x: x0 + col * HEX_X,
    y: GRID_TOP - row * HEX_Y,
  };
}

export function neighbors(col: number, row: number): Array<[number, number]> {
  const odd = row % 2 === 1;
  const deltas: Array<[number, number]> = odd
    ? [
        [-1, 0],
        [1, 0],
        [0, -1],
        [1, -1],
        [0, 1],
        [1, 1],
      ]
    : [
        [-1, 0],
        [1, 0],
        [-1, -1],
        [0, -1],
        [-1, 1],
        [0, 1],
      ];
  const out: Array<[number, number]> = [];
  for (const [dc, dr] of deltas) {
    const nc = col + dc;
    const nr = row + dr;
    if (nr < 0 || nc < 0 || nc >= colsInRow(nr)) continue;
    out.push([nc, nr]);
  }
  return out;
}

export function slotIndexForX(x: number): number {
  const inner = WALL_X * 2;
  const t = (x + WALL_X) / inner;
  const i = Math.floor(t * SLOT_MULT.length);
  return Math.max(0, Math.min(SLOT_MULT.length - 1, i));
}

export function slotCenterX(index: number): number {
  const w = (WALL_X * 2) / SLOT_MULT.length;
  return -WALL_X + w * (index + 0.5);
}
