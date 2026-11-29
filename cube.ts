// Rubik's cube model, written from scratch for this entry.
//
// The move definitions are derived here from the facelet geometry itself
// (the 54-facelet net: faces U, R, F, D, L, B, nine facelets each, read row
// by row as the face is seen from outside with U up), not copied from any
// solver: each facelet gets a 3D position and outward normal, a clockwise
// face turn is a -90 degree rotation about the face's outward axis, and the
// resulting facelet permutation is converted into cubie form. The corner /
// edge facelet lists follow the same net diagram.
//
// A cube state is the usual cubie form: cp/co (8 corners), ep/eo (12 edges).
// A move is stored as a cube state: applying move M to state S gives
//   newCp[to] = S.cp[M.cp[to]],  newCo[to] = (S.co[M.cp[to]] + M.co[to]) % 3
// (and the same for edges mod 2), i.e. the cubie that ends at position `to`
// after the move is the one that started at M.cp[to].
//
// Move numbers: face * 3 + power, faces U R F D L B, power 0 = quarter turn
// clockwise, 1 = half turn, 2 = counter-clockwise quarter turn.

export const FACES = 'URFDLB';

// Corner positions URF UFL ULB UBR DFR DLF DBL DRB, each as its 3 facelets.
export const CORNER_FACELETS: number[][] = [
  [8, 9, 20],
  [6, 18, 38],
  [0, 36, 47],
  [2, 45, 11],
  [29, 26, 15],
  [27, 44, 24],
  [33, 53, 42],
  [35, 17, 51],
];
// Edge positions UR UF UL UB DR DF DL DB FR FL BL BR, each as its 2 facelets.
export const EDGE_FACELETS: number[][] = [
  [5, 10],
  [7, 19],
  [3, 37],
  [1, 46],
  [32, 16],
  [28, 25],
  [30, 43],
  [34, 52],
  [23, 12],
  [21, 41],
  [50, 39],
  [48, 14],
];

export const CORNER_COLORS = ['URF', 'UFL', 'ULB', 'UBR', 'DFR', 'DLF', 'DBL', 'DRB'];
export const EDGE_COLORS = ['UR', 'UF', 'UL', 'UB', 'DR', 'DF', 'DL', 'DB', 'FR', 'FL', 'BL', 'BR'];

export interface CubeState {
  cp: number[];
  co: number[];
  ep: number[];
  eo: number[];
}

export function solvedState(): CubeState {
  return {
    cp: [0, 1, 2, 3, 4, 5, 6, 7],
    co: [0, 0, 0, 0, 0, 0, 0, 0],
    ep: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
    eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  };
}

export function cloneState(s: CubeState): CubeState {
  return { cp: s.cp.slice(), co: s.co.slice(), ep: s.ep.slice(), eo: s.eo.slice() };
}

/** The state for "do a, then b" (composition in application order). */
export function composeMoves(a: CubeState, b: CubeState): CubeState {
  const cp = new Array<number>(8);
  const co = new Array<number>(8);
  const ep = new Array<number>(12);
  const eo = new Array<number>(12);
  for (let to = 0; to < 8; to++) {
    cp[to] = a.cp[b.cp[to]];
    co[to] = (a.co[b.cp[to]] + b.co[to]) % 3;
  }
  for (let to = 0; to < 12; to++) {
    ep[to] = a.ep[b.ep[to]];
    eo[to] = (a.eo[b.ep[to]] + b.eo[to]) % 2;
  }
  return { cp, co, ep, eo };
}

/** Applies move state `m` to `s` in place. */
export function applyMoveState(s: CubeState, m: CubeState): void {
  const cp = new Array<number>(8);
  const co = new Array<number>(8);
  const ep = new Array<number>(12);
  const eo = new Array<number>(12);
  for (let to = 0; to < 8; to++) {
    cp[to] = s.cp[m.cp[to]];
    co[to] = (s.co[m.cp[to]] + m.co[to]) % 3;
  }
  for (let to = 0; to < 12; to++) {
    ep[to] = s.ep[m.ep[to]];
    eo[to] = (s.eo[m.ep[to]] + m.eo[to]) % 2;
  }
  s.cp = cp;
  s.co = co;
  s.ep = ep;
  s.eo = eo;
}

export function isSolved(s: CubeState): boolean {
  for (let i = 0; i < 8; i++) if (s.cp[i] !== i || s.co[i] !== 0) return false;
  for (let i = 0; i < 12; i++) if (s.ep[i] !== i || s.eo[i] !== 0) return false;
  return true;
}

// ---------------------------------------------------------------- facelets

export function toFacelets(s: CubeState): string {
  const out = new Array<string>(54);
  for (let i = 0; i < 6; i++) out[9 * i + 4] = FACES[i];
  for (let i = 0; i < 8; i++) {
    for (let n = 0; n < 3; n++) {
      out[CORNER_FACELETS[i][(n + s.co[i]) % 3]] = CORNER_COLORS[s.cp[i]][n];
    }
  }
  for (let i = 0; i < 12; i++) {
    for (let n = 0; n < 2; n++) {
      out[EDGE_FACELETS[i][(n + s.eo[i]) % 2]] = EDGE_COLORS[s.ep[i]][n];
    }
  }
  return out.join('');
}

/** The cube a 54-letter facelet string names, or null when it names none. */
export function fromFacelets(s: string): CubeState | null {
  if (typeof s !== 'string' || !/^[URFDLB]{54}$/.test(s)) return null;
  for (let i = 0; i < 6; i++) if (s[9 * i + 4] !== FACES[i]) return null;
  const c = solvedState();
  const seenC = new Set<number>();
  for (let i = 0; i < 8; i++) {
    let ori = 0;
    while (ori < 3 && s[CORNER_FACELETS[i][ori]] !== 'U' && s[CORNER_FACELETS[i][ori]] !== 'D') ori++;
    if (ori === 3) return null;
    const col1 = s[CORNER_FACELETS[i][(ori + 1) % 3]];
    const col2 = s[CORNER_FACELETS[i][(ori + 2) % 3]];
    const j = CORNER_COLORS.findIndex(
      (cc) => cc[0] === s[CORNER_FACELETS[i][ori]] && cc[1] === col1 && cc[2] === col2,
    );
    if (j < 0 || seenC.has(j)) return null;
    seenC.add(j);
    c.cp[i] = j;
    c.co[i] = ori;
  }
  const seenE = new Set<number>();
  for (let i = 0; i < 12; i++) {
    const a = s[EDGE_FACELETS[i][0]];
    const b = s[EDGE_FACELETS[i][1]];
    let j = EDGE_COLORS.findIndex((ec) => ec[0] === a && ec[1] === b);
    let o = 0;
    if (j < 0) {
      j = EDGE_COLORS.findIndex((ec) => ec[0] === b && ec[1] === a);
      o = 1;
    }
    if (j < 0 || seenE.has(j)) return null;
    seenE.add(j);
    c.ep[i] = j;
    c.eo[i] = o;
  }
  if (toFacelets(c) !== s) return null;
  return c;
}

// ---------------------------------------------------------------- geometry

type Vec = [number, number, number];

/** 3D position and outward normal of facelet i, from the net diagram. */
function faceletGeometry(i: number): { pos: Vec; normal: Vec } {
  const face = (i / 9) | 0;
  const r = (((i % 9) / 3) | 0);
  const c = i % 3;
  switch (face) {
    case 0: return { pos: [c - 1, 1, r - 1], normal: [0, 1, 0] }; // U
    case 1: return { pos: [1, 1 - r, 1 - c], normal: [1, 0, 0] }; // R
    case 2: return { pos: [c - 1, 1 - r, 1], normal: [0, 0, 1] }; // F
    case 3: return { pos: [c - 1, -1, 1 - r], normal: [0, -1, 0] }; // D
    case 4: return { pos: [-1, 1 - r, c - 1], normal: [-1, 0, 0] }; // L
    default: return { pos: [1 - c, 1 - r, -1], normal: [0, 0, -1] }; // B
  }
}

function cross(a: Vec, b: Vec): Vec {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function dot(a: Vec, b: Vec): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

/** Rotate v by -90 degrees about unit axis a (clockwise seen from +a). */
function rotMinus90(a: Vec, v: Vec): Vec {
  const axv = cross(a, v);
  const d = dot(a, v);
  return [a[0] * d - axv[0], a[1] * d - axv[1], a[2] * d - axv[2]];
}

const FACE_AXIS: Vec[] = [
  [0, 1, 0], // U
  [1, 0, 0], // R
  [0, 0, 1], // F
  [0, -1, 0], // D
  [-1, 0, 0], // L
  [0, 0, -1], // B
];

/** Facelet permutation of a clockwise quarter turn of `face`: perm[i] = where facelet i goes. */
function quarterTurnPerm(face: number): number[] {
  const axis = FACE_AXIS[face];
  const geo: { pos: Vec; normal: Vec }[] = [];
  const byKey = new Map<string, number>();
  for (let i = 0; i < 54; i++) {
    const g = faceletGeometry(i);
    geo.push(g);
    byKey.set(g.pos.join(',') + '|' + g.normal.join(','), i);
  }
  const perm = new Array<number>(54);
  for (let i = 0; i < 54; i++) {
    if (dot(geo[i].pos, axis) !== 1) {
      perm[i] = i;
      continue;
    }
    const p2 = rotMinus90(axis, geo[i].pos);
    const n2 = rotMinus90(axis, geo[i].normal);
    const j = byKey.get(p2.join(',') + '|' + n2.join(','));
    if (j === undefined) throw new Error('geometry: lost facelet ' + i);
    perm[i] = j;
  }
  return perm;
}

/** The 6 quarter-turn moves, derived from the geometry above. */
function deriveQuarterMoves(): CubeState[] {
  const solved = 'UUUUUUUUURRRRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB';
  const out: CubeState[] = [];
  for (let face = 0; face < 6; face++) {
    const perm = quarterTurnPerm(face);
    const t = new Array<string>(54);
    for (let i = 0; i < 54; i++) t[perm[i]] = solved[i];
    const mv = fromFacelets(t.join(''));
    if (mv === null) throw new Error('geometry: quarter turn ' + FACES[face] + ' is not a cube');
    out.push(mv);
  }
  return out;
}

/** The 18 moves: face * 3 + power (0 quarter, 1 half, 2 counter-quarter). */
export const MOVES: CubeState[] = (() => {
  const q = deriveQuarterMoves();
  const all: CubeState[] = [];
  for (let face = 0; face < 6; face++) {
    const half = composeMoves(q[face], q[face]);
    const prime = composeMoves(half, q[face]);
    all.push(q[face], half, prime);
  }
  return all;
})();

export function moveName(m: number): string {
  return FACES[(m / 3) | 0] + ['', '2', "'"][m % 3];
}

export function applyMoves(s: CubeState, moves: number[]): void {
  for (const m of moves) applyMoveState(s, MOVES[m]);
}
