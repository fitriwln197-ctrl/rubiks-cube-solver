// Coordinates, move tables and pruning tables for the two-phase search.
//
// Written from scratch. The coordinates are the standard Kociemba ones:
//   phase 1: corner twist (3^7), edge flip (2^11), slice (which 4 of the 12
//     edge slots hold the middle-layer edges FR FL BL BR: C(12,4) = 495)
//   phase 2: corner permutation of URF..DLF and edge permutation of UR..DF
//     (each 20160 = C(8,6) * 6!), the permutation of the slice edges
//     (24), and corner parity (2).
// Every table is generated at runtime from the move definitions in cube.ts,
// so the repository stays small; generation is deterministic (fixed order,
// no clock, no randomness).
//
// Index conventions (mine, used consistently everywhere here):
//   a combination of k positions out of n ranks as sum C(p_i, i+1) over the
//   positions sorted ascending; a permutation ranks by its Lehman code.

import { MOVES, applyMoveState, cloneState, solvedState } from './cube.ts';
import type { CubeState } from './cube.ts';

export const N_TWIST = 2187;
export const N_FLIP = 2048;
export const N_SLICE = 495;
export const N_SLICE_PERM = 24;
export const N_FRTOBR = N_SLICE * N_SLICE_PERM; // 11880
export const N_URFTODLF = 20160;
export const N_URTODF = 20160;
export const N_URTOUL = 1320;
export const N_UBTODF = 1320;
export const N_PARITY = 2;

/** Phase 2 moves: U U2 U' R2 F2 D D2 D' L2 B2. */
export const MOVES2 = [0, 1, 2, 4, 7, 9, 10, 11, 13, 16];
export const IN_MOVES2 = new Uint8Array(18);
for (const m of MOVES2) IN_MOVES2[m] = 1;

const FACT = [1, 1, 2, 6, 24, 120, 720, 5040, 40320];

function binom(n: number, k: number): number {
  if (k < 0 || k > n || n < 0) return 0;
  if (k > n - k) k = n - k;
  let r = 1;
  for (let i = 0; i < k; i++) r = (r * (n - i)) / (i + 1);
  return Math.round(r);
}

/** Rank of sorted positions p[0..k-1] chosen from 0..n-1. */
function combRank(p: number[]): number {
  let r = 0;
  for (let i = 0; i < p.length; i++) r += binom(p[i], i + 1);
  return r;
}

/** Positions (sorted ascending) of combination index `rank`, k out of n. */
function combUnrank(rank: number, k: number, n: number): number[] {
  const p = new Array<number>(k);
  let r = rank;
  for (let i = k; i >= 1; i--) {
    // largest c with C(c, i) <= r, and c < (i < k ? p[i] : n)
    let c = i - 1;
    const hi = i < k ? p[i] - 1 : n - 1;
    while (c + 1 <= hi && binom(c + 1, i) <= r) c++;
    p[i - 1] = c;
    r -= binom(c, i);
  }
  return p;
}

/** Lehmer-code rank of permutation `seq` (values are a permutation of 0..k-1). */
function permRank(seq: number[]): number {
  const k = seq.length;
  let r = 0;
  for (let i = 0; i < k; i++) {
    let smaller = 0;
    for (let j = i + 1; j < k; j++) if (seq[j] < seq[i]) smaller++;
    r += smaller * FACT[k - 1 - i];
  }
  return r;
}

/** Permutation of 0..k-1 with Lehmer rank `rank`. */
function permUnrank(rank: number, k: number): number[] {
  const avail: number[] = [];
  for (let i = 0; i < k; i++) avail.push(i);
  const out = new Array<number>(k);
  let r = rank;
  for (let i = 0; i < k; i++) {
    const f = FACT[k - 1 - i];
    const idx = (r / f) | 0;
    r -= idx * f;
    out[i] = avail.splice(idx, 1)[0];
  }
  return out;
}

// ---------------------------------------------------------------- coordinates

export function twistOf(s: CubeState): number {
  let v = 0;
  for (let i = 0; i < 7; i++) v = 3 * v + s.co[i];
  return v;
}

export function setTwist(s: CubeState, v: number): void {
  let sum = 0;
  for (let i = 6; i >= 0; i--) {
    s.co[i] = v % 3;
    sum += s.co[i];
    v = (v / 3) | 0;
  }
  s.co[7] = (3 - (sum % 3)) % 3;
}

export function flipOf(s: CubeState): number {
  let v = 0;
  for (let i = 0; i < 11; i++) v = 2 * v + s.eo[i];
  return v;
}

export function setFlip(s: CubeState, v: number): void {
  let sum = 0;
  for (let i = 10; i >= 0; i--) {
    s.eo[i] = v % 2;
    sum += s.eo[i];
    v = (v / 2) | 0;
  }
  s.eo[11] = (2 - (sum % 2)) % 2;
}

/** Positions (ascending) of the 4 slice edges (8..11) in the edge slots. */
function slicePositions(s: CubeState): number[] {
  const p: number[] = [];
  for (let j = 0; j < 12; j++) if (s.ep[j] >= 8) p.push(j);
  return p;
}

export function sliceOf(s: CubeState): number {
  return combRank(slicePositions(s));
}

function setSlice(s: CubeState, rank: number): void {
  const pos = combUnrank(rank, 4, 12);
  const inSlice = new Uint8Array(12);
  for (const p of pos) inSlice[p] = 1;
  let next = 0;
  for (let j = 0; j < 12; j++) {
    if (inSlice[j]) {
      s.ep[j] = 8 + pos.indexOf(j);
      s.eo[j] = 0;
    } else {
      s.ep[j] = next++;
      s.eo[j] = 0;
    }
  }
}

/** FRtoBR index = slice * 24 + permutation of the 4 slice edges. */
export function frtoBrOf(s: CubeState): number {
  const pos = slicePositions(s);
  const seq: number[] = [];
  for (const p of pos) seq.push(s.ep[p] - 8);
  return combRank(pos) * 24 + permRank(seq);
}

export function setFrtoBr(s: CubeState, idx: number): void {
  const slice = (idx / 24) | 0;
  const perm = permUnrank(idx % 24, 4);
  const pos = combUnrank(slice, 4, 12);
  const inSlice = new Uint8Array(12);
  for (const p of pos) inSlice[p] = 1;
  let next = 0;
  for (let j = 0; j < 12; j++) {
    if (inSlice[j]) {
      s.ep[j] = 8 + perm[pos.indexOf(j)];
      s.eo[j] = 0;
    } else {
      s.ep[j] = next++;
      s.eo[j] = 0;
    }
  }
}

export function urfToDlfOf(s: CubeState): number {
  const pos: number[] = [];
  for (let j = 0; j < 8; j++) if (s.cp[j] < 6) pos.push(j);
  const seq: number[] = [];
  for (const p of pos) seq.push(s.cp[p]);
  return combRank(pos) * 720 + permRank(seq);
}

export function setUrfToDlf(s: CubeState, idx: number): void {
  const comb = (idx / 720) | 0;
  const perm = permUnrank(idx % 720, 6);
  const pos = combUnrank(comb, 6, 8);
  const inSet = new Uint8Array(8);
  for (const p of pos) inSet[p] = 1;
  let next = 6;
  for (let j = 0; j < 8; j++) {
    if (inSet[j]) {
      s.cp[j] = perm[pos.indexOf(j)];
      s.co[j] = 0;
    } else {
      s.cp[j] = next++;
      s.co[j] = 0;
    }
  }
}

/**
 * URtoDF index: permutation of edges 0..5 among slots 0..7. Only meaningful
 * for states inside phase 2, where the slice edges sit in slots 8..11.
 */
export function urToDfOf(s: CubeState): number {
  const pos: number[] = [];
  for (let j = 0; j < 8; j++) if (s.ep[j] < 6) pos.push(j);
  const seq: number[] = [];
  for (const p of pos) seq.push(s.ep[p]);
  return combRank(pos) * 720 + permRank(seq);
}

export function setUrToDf(s: CubeState, idx: number): void {
  const comb = (idx / 720) | 0;
  const perm = permUnrank(idx % 720, 6);
  const pos = combUnrank(comb, 6, 8);
  const inSet = new Uint8Array(8);
  for (const p of pos) inSet[p] = 1;
  let next = 6;
  for (let j = 0; j < 8; j++) {
    if (inSet[j]) {
      s.ep[j] = perm[pos.indexOf(j)];
      s.eo[j] = 0;
    } else {
      s.ep[j] = next++;
      s.eo[j] = 0;
    }
  }
  for (let j = 8; j < 12; j++) {
    s.ep[j] = j;
    s.eo[j] = 0;
  }
}

/** Positions of edges 0..2 among the 12 slots: C(12,3)*3! = 1320. */
export function urToUlOf(s: CubeState): number {
  const pos: number[] = [];
  for (let j = 0; j < 12; j++) if (s.ep[j] < 3) pos.push(j);
  const seq: number[] = [];
  for (const p of pos) seq.push(s.ep[p]);
  return combRank(pos) * 6 + permRank(seq);
}

export function setUrToUl(s: CubeState, idx: number): void {
  const comb = (idx / 6) | 0;
  const perm = permUnrank(idx % 6, 3);
  const pos = combUnrank(comb, 3, 12);
  const inSet = new Uint8Array(12);
  for (const p of pos) inSet[p] = 1;
  const rest = [3, 4, 5, 6, 7, 8, 9, 10, 11];
  let ri = 0;
  for (let j = 0; j < 12; j++) {
    if (inSet[j]) {
      s.ep[j] = perm[pos.indexOf(j)];
      s.eo[j] = 0;
    } else {
      s.ep[j] = rest[ri++];
      s.eo[j] = 0;
    }
  }
}

/** Positions of edges 3..5 among the 12 slots: C(12,3)*3! = 1320. */
export function ubToDfOf(s: CubeState): number {
  const pos: number[] = [];
  for (let j = 0; j < 12; j++) if (s.ep[j] >= 3 && s.ep[j] < 6) pos.push(j);
  const seq: number[] = [];
  for (const p of pos) seq.push(s.ep[p] - 3);
  return combRank(pos) * 6 + permRank(seq);
}

export function setUbToDf(s: CubeState, idx: number): void {
  const comb = (idx / 6) | 0;
  const perm = permUnrank(idx % 6, 3);
  const pos = combUnrank(comb, 3, 12);
  const inSet = new Uint8Array(12);
  for (const p of pos) inSet[p] = 1;
  const rest = [0, 1, 2, 6, 7, 8, 9, 10, 11];
  let ri = 0;
  for (let j = 0; j < 12; j++) {
    if (inSet[j]) {
      s.ep[j] = 3 + perm[pos.indexOf(j)];
      s.eo[j] = 0;
    } else {
      s.ep[j] = rest[ri++];
      s.eo[j] = 0;
    }
  }
}

/** Corner parity: 0 even, 1 odd. */
export function cornerParityOf(s: CubeState): number {
  let inv = 0;
  for (let i = 7; i >= 1; i--) {
    for (let j = i - 1; j >= 0; j--) if (s.cp[j] > s.cp[i]) inv++;
  }
  return inv % 2;
}

/** The slice index of the solved cube (494 under this ranking). */
export const SLICE_SOLVED = sliceOf(solvedState());

// ---------------------------------------------------------------- tables

export interface Tables {
  twistMove: Int32Array;
  flipMove: Int32Array;
  frtoBrMove: Int32Array;
  urfToDlfMove: Int32Array;
  urToDfMove: Int32Array;
  urToUlMove: Int32Array;
  ubToDfMove: Int32Array;
  sliceMove: Int32Array;
  pruneFlipSlice: Uint8Array;
  pruneTwistSlice: Uint8Array;
  pruneUrToDf: Uint8Array;
  pruneUrfToDlf: Uint8Array;
}

function buildMoveTable(
  size: number,
  set: (s: CubeState, i: number) => void,
  get: (s: CubeState) => number,
  moves: number[],
): Int32Array {
  const t = new Int32Array(size * 18);
  const base = solvedState();
  for (let i = 0; i < size; i++) {
    const s = cloneState(base);
    set(s, i);
    for (const m of moves) {
      const w = cloneState(s);
      applyMoveState(w, MOVES[m]);
      t[i * 18 + m] = get(w);
    }
  }
  return t;
}

/** Breadth-first pruning table, distances from `start` (the solved index). */
function buildPruneTable(size: number, start: number, moves: number[], next: (i: number, m: number) => number): Uint8Array {
  const t = new Uint8Array(size).fill(255);
  t[start] = 0;
  const queue = new Int32Array(size);
  let head = 0;
  let tail = 1;
  queue[0] = start;
  let done = 1;
  while (head < tail) {
    const i = queue[head++];
    const d = t[i];
    for (const m of moves) {
      const j = next(i, m);
      if (j < 0 || j >= size) continue;
      if (t[j] === 255) {
        t[j] = d + 1;
        queue[tail++] = j;
        if (++done === size) return t;
      }
    }
  }
  return t;
}

const ALL18 = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17];

export function buildTables(): Tables {
  const twistMove = buildMoveTable(N_TWIST, setTwist, twistOf, ALL18);
  const flipMove = buildMoveTable(N_FLIP, setFlip, flipOf, ALL18);
  const frtoBrMove = buildMoveTable(N_FRTOBR, setFrtoBr, frtoBrOf, ALL18);
  const urfToDlfMove = buildMoveTable(N_URFTODLF, setUrfToDlf, urfToDlfOf, ALL18);
  const urToDfMove = buildMoveTable(N_URTODF, setUrToDf, urToDfOf, MOVES2);
  const urToUlMove = buildMoveTable(N_URTOUL, setUrToUl, urToUlOf, ALL18);
  const ubToDfMove = buildMoveTable(N_UBTODF, setUbToDf, ubToDfOf, ALL18);

  // Slice transition, from the FRtoBR table (permutation part 0 as representative).
  const sliceMove = new Int32Array(N_SLICE * 18);
  for (let s = 0; s < N_SLICE; s++) {
    for (let m = 0; m < 18; m++) {
      sliceMove[s * 18 + m] = ((frtoBrMove[s * 24 * 18 + m] / 24) | 0);
    }
  }

  // The solved slice index is not 0 under this ranking (solved slice edges
  // sit in slots 8..11), so phase-1 tables BFS from the solved index.
  const sliceSolved = sliceOf(solvedState());
  const pruneFlipSlice = buildPruneTable(N_FLIP * N_SLICE, sliceSolved, ALL18, (i, m) => {
    const slice = i % N_SLICE;
    const flip = (i / N_SLICE) | 0;
    return flipMove[flip * 18 + m] * N_SLICE + sliceMove[slice * 18 + m];
  });
  const pruneTwistSlice = buildPruneTable(N_TWIST * N_SLICE, sliceSolved, ALL18, (i, m) => {
    const slice = i % N_SLICE;
    const twist = (i / N_SLICE) | 0;
    return twistMove[twist * 18 + m] * N_SLICE + sliceMove[slice * 18 + m];
  });

  // Phase 2 pruning: index (coord * 24 + slicePerm) * 2 + parity. A phase-2
  // move keeps the slice edges in their slots, so a phase-2 state's FRtoBR
  // index is SLICE_SOLVED * 24 + slicePerm; the representative below uses
  // that full index, and the result's permutation part is its % 24.
  const parityAfter = (parity: number, m: number): number =>
    m % 3 === 1 ? parity : 1 - parity;
  const slicePermAfter = (perm: number, m: number): number =>
    frtoBrMove[(SLICE_SOLVED * 24 + perm) * 18 + m] % 24;
  const pruneUrToDf = buildPruneTable(N_URTODF * N_SLICE_PERM * N_PARITY, 0, MOVES2, (i, m) => {
    const parity = i % 2;
    const perm = ((i / 2) | 0) % N_SLICE_PERM;
    const coord = ((i / 2 / N_SLICE_PERM) | 0);
    return (urToDfMove[coord * 18 + m] * N_SLICE_PERM + slicePermAfter(perm, m)) * 2 + parityAfter(parity, m);
  });
  const pruneUrfToDlf = buildPruneTable(N_URFTODLF * N_SLICE_PERM * N_PARITY, 0, MOVES2, (i, m) => {
    const parity = i % 2;
    const perm = ((i / 2) | 0) % N_SLICE_PERM;
    const coord = ((i / 2 / N_SLICE_PERM) | 0);
    return (urfToDlfMove[coord * 18 + m] * N_SLICE_PERM + slicePermAfter(perm, m)) * 2 + parityAfter(parity, m);
  });

  return {
    twistMove,
    flipMove,
    frtoBrMove,
    urfToDlfMove,
    urToDfMove,
    urToUlMove,
    ubToDfMove,
    sliceMove,
    pruneFlipSlice,
    pruneTwistSlice,
    pruneUrToDf,
    pruneUrfToDlf,
  };
}

/**
 * Merge URtoUL + UBtoDF into a URtoDF index: the two placements must not
 * overlap (guaranteed for phase-2 states). Returns -1 on overlap.
 */
export function mergeUrToDf(urToUl: number, ubToDf: number): number {
  const a = solvedState();
  setUrToUl(a, urToUl);
  const b = solvedState();
  setUbToDf(b, ubToDf);
  // Edges 0..2 from a, edges 3..5 from b; in a phase-2 state the two
  // placements never overlap. The two slots of 0..7 left over hold edges
  // 6 and 7 (their order does not affect the URtoDF index).
  const ep = new Array<number>(12).fill(-1);
  for (let j = 0; j < 12; j++) {
    if (a.ep[j] < 3) ep[j] = a.ep[j];
    if (b.ep[j] >= 3 && b.ep[j] < 6) {
      if (ep[j] !== -1) return -1;
      ep[j] = b.ep[j];
    }
  }
  let next = 6;
  for (let j = 0; j < 8; j++) if (ep[j] === -1) ep[j] = next++;
  for (let j = 8; j < 12; j++) ep[j] = j;
  const s = solvedState();
  s.ep = ep;
  return urToDfOf(s);
}
