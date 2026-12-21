import { BOMB, RAINBOW, colsInRow } from "./constants";

export type LevelDef = {
  name: string;
  shots: number;
  rows: string[];
};

const CHAR: Record<string, number> = {
  R: 0,
  O: 1,
  Y: 2,
  G: 3,
  B: 4,
  P: 5,
  W: RAINBOW,
  X: BOMB,
};

export const LEVELS: LevelDef[] = [
  {
    name: "悬吊葡萄串",
    shots: 22,
    rows: [
      "YYRR.OOGG",
      "YRRR.OOO",
      ".YRR.OOG.",
      "...R....",
      ".BBB.PPP.",
      "GBYY.PPG",
      ".GB.G.PY.",
      "..Y.G.B.",
    ],
  },
  {
    name: "彩色拱门",
    shots: 20,
    rows: [
      "RROOOOORR",
      "YY....GG",
      "B.......P",
      "B.RRR..P",
      ".Y.RWR.G.",
      "..G..B..",
      ".PP...YY.",
      "OO....BB",
      ".G.P.P.R.",
    ],
  },
  {
    name: "菱形核心",
    shots: 18,
    rows: [
      "....R....",
      "...OYO..",
      "..GBBBG..",
      ".PYYXYYP",
      "..GBBBG..",
      "...OYO..",
      "....R....",
      ".R.....P",
      "GG.....BB",
    ],
  },
  {
    name: "双塔结构",
    shots: 18,
    rows: [
      "RR.....OO",
      "RRR..OOO",
      "RR.....OO",
      "YY....GG",
      "YYB...PGG",
      ".YB...PG",
      "..BWWWP..",
      ".BB...PP",
      "BB.....PP",
    ],
  },
  {
    name: "糖霜回廊",
    shots: 16,
    rows: [
      "RYGBPOYGB",
      "POYGBRYP",
      "GBPOYGBPO",
      "YGBRYPOY",
      "BPOYGBRYG",
      "OYGBRYPO",
      "XRYGBPOYG",
      "GBPOYGBR",
    ],
  },
];

export function parseLevel(def: LevelDef): Array<Array<number | null>> {
  return def.rows.map((row, r) => {
    const width = colsInRow(r);
    const cells: Array<number | null> = [];
    for (let c = 0; c < width; c++) {
      const ch = row[c] ?? ".";
      cells.push(ch === "." || ch === " " ? null : (CHAR[ch] ?? null));
    }
    return cells;
  });
}

export function randomFormation(level: number, seed = Math.random()): Array<Array<number | null>> {
  const rows = 7 + Math.min(3, Math.floor(level / 2));
  const grid: Array<Array<number | null>> = [];
  let rng = seed;
  const rand = () => {
    rng = (rng * 16807 + 0.17) % 1;
    return rng;
  };
  for (let r = 0; r < rows; r++) {
    const width = colsInRow(r);
    const line: Array<number | null> = [];
    for (let c = 0; c < width; c++) {
      const edgeDrop = r > 4 && (c === 0 || c === width - 1) && rand() < 0.35;
      if (edgeDrop || (r > 5 && rand() < 0.12)) {
        line.push(null);
        continue;
      }
      if (rand() < 0.08 && c > 0 && line[c - 1] !== null) line.push(line[c - 1]!);
      else line.push(Math.floor(rand() * 6));
    }
    grid.push(line);
  }
  if (level >= 2) {
    const rr = 2 + Math.floor(rand() * 3);
    const row = grid[rr];
    if (row) row[Math.floor(rand() * row.length)] = rand() < 0.5 ? RAINBOW : BOMB;
  }
  const top = grid[0];
  if (top) {
    for (let c = 0; c < top.length; c++) {
      if (top[c] === null) top[c] = Math.floor(rand() * 6);
    }
  }
  return grid;
}

export function levelFor(index: number): { name: string; shots: number; grid: Array<Array<number | null>> } {
  if (index < LEVELS.length) {
    const def = LEVELS[index]!;
    return { name: def.name, shots: def.shots, grid: parseLevel(def) };
  }
  const n = index + 1;
  return {
    name: `无尽糖阵 ${n}`,
    shots: Math.max(12, 18 - Math.floor((index - LEVELS.length) / 2)),
    grid: randomFormation(index),
  };
}
