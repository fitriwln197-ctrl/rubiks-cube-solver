// Two-phase search (Kociemba's algorithm), written from scratch.
//
// Phase 1 drives the cube into the subgroup <U, D, R2, F2, L2, B2> (all
// corners/edges oriented, slice edges in their slots); phase 2 finishes
// inside that subgroup. Both phases are depth-first with pruning tables and
// iterative deepening; the search keeps the shortest solution found within a
// fixed NODE budget. The budget counts search nodes only -- never the wall
// clock -- so two runs write identical bytes.
//
// Move restrictions (no face twice in a row; opposite faces only in the
// order U before D, R before L, F before B) keep the search tree small
// without losing solutions.

import { moveName } from './cube.ts';
import type { CubeState } from './cube.ts';
import {
  IN_MOVES2,
  N_PARITY,
  N_SLICE,
  N_SLICE_PERM,
  N_URFTODLF,
  N_URTODF,
  SLICE_SOLVED,
  cornerParityOf,
  flipOf,
  frtoBrOf,
  mergeUrToDf,
  sliceOf,
  twistOf,
  ubToDfOf,
  urToDfOf,
  urToUlOf,
  urfToDlfOf,
} from './tables.ts';
import type { Tables } from './tables.ts';

export interface SolveResult {
  moves: number[] | null;
  nodes: number;
}

export interface SolveOptions {
  maxLength: number;
  nodeBudget: number;
  /** Called (deterministically) whenever a shorter solution is found. */
  onBest?: (len: number, nodes: number) => void;
  /**
   * Order in which faces are tried (a permutation of 0..5 = U R F D L B).
   * Only changes the enumeration order, never the result set; a different
   * order finds different solutions first.
   */
  faceOrder?: number[];
  /** Stop as soon as a solution of this length or shorter is found. */
  stopAt?: number;
}

/** Moves allowed after a move of face `last` (6 = none yet), in face order. */
function buildNext(order: number[]): { next1: Int8Array[]; next2: Int8Array[] } {
  const next1: Int8Array[] = [];
  const next2: Int8Array[] = [];
  for (let last = 0; last < 7; last++) {
    const l1: number[] = [];
    const l2: number[] = [];
    for (const face of order) {
      if (last === 6 || (face !== last && face !== last - 3)) {
        for (let p = 0; p < 3; p++) l1.push(face * 3 + p);
        if (face === 0 || face === 3) {
          for (let p = 0; p < 3; p++) l2.push(face * 3 + p);
        } else {
          l2.push(face * 3 + 1);
        }
      }
    }
    next1.push(Int8Array.from(l1));
    next2.push(Int8Array.from(l2));
  }
  return { next1, next2 };
}

export function solveCube(cube: CubeState, T: Tables, opts: SolveOptions): SolveResult {
  const { maxLength, nodeBudget, onBest, faceOrder, stopAt } = opts;
  const { next1: NEXT1, next2: NEXT2 } = buildNext(faceOrder ?? [0, 1, 2, 3, 4, 5]);
  const flip0 = flipOf(cube);
  const twist0 = twistOf(cube);
  const frtoBr0 = frtoBrOf(cube);
  const slice0 = (frtoBr0 / 24) | 0;
  const parity0 = cornerParityOf(cube);
  const urfToDlf0 = urfToDlfOf(cube);
  const urToUl0 = urToUlOf(cube);
  const ubToDf0 = ubToDfOf(cube);

  const path = new Int8Array(64);
  let best: number[] | null = null;
  let bestLen = maxLength + 1;
  let spent = 0;
  let stop = false;

  const dist1 = (flip: number, twist: number, slice: number): number =>
    Math.max(T.pruneFlipSlice[flip * N_SLICE + slice], T.pruneTwistSlice[twist * N_SLICE + slice]);

  const dist2 = (urToDf: number, urfToDlf: number, slicePerm: number, parity: number): number =>
    Math.max(
      T.pruneUrToDf[(urToDf * N_SLICE_PERM + slicePerm) * N_PARITY + parity],
      T.pruneUrfToDlf[(urfToDlf * N_SLICE_PERM + slicePerm) * N_PARITY + parity],
    );

  function phase2(
    depth: number,
    togo: number,
    urToDf: number,
    urfToDlf: number,
    slicePerm: number,
    parity: number,
    last: number,
  ): boolean {
    if (++spent > nodeBudget) {
      stop = true;
      return false;
    }
    if (togo === 0) return dist2(urToDf, urfToDlf, slicePerm, parity) === 0;
    if (dist2(urToDf, urfToDlf, slicePerm, parity) > togo) return false;
    const next = NEXT2[last];
    for (let k = 0; k < next.length; k++) {
      const m = next[k];
      path[depth] = m;
      if (
        phase2(
          depth + 1,
          togo - 1,
          T.urToDfMove[urToDf * 18 + m],
          T.urfToDlfMove[urfToDlf * 18 + m],
          T.frtoBrMove[(SLICE_SOLVED * 24 + slicePerm) * 18 + m] % N_SLICE_PERM,
          m % 3 === 1 ? parity : 1 - parity,
          (m / 3) | 0,
        )
      ) {
        return true;
      }
      if (stop) return false;
    }
    return false;
  }

  function startPhase2(d1: number): void {
    let urfToDlf = urfToDlf0;
    let frtoBr = frtoBr0;
    let parity = parity0;
    let urToUl = urToUl0;
    let ubToDf = ubToDf0;
    for (let i = 0; i < d1; i++) {
      const m = path[i];
      urfToDlf = T.urfToDlfMove[urfToDlf * 18 + m];
      frtoBr = T.frtoBrMove[frtoBr * 18 + m];
      parity = m % 3 === 1 ? parity : 1 - parity;
      urToUl = T.urToUlMove[urToUl * 18 + m];
      ubToDf = T.ubToDfMove[ubToDf * 18 + m];
    }
    const urToDf = mergeUrToDf(urToUl, ubToDf);
    if (urToDf < 0) return;
    const last = d1 === 0 ? 6 : (path[d1 - 1] / 3) | 0;
    const d2min = dist2(urToDf, urfToDlf, frtoBr % 24, parity);
    for (let d2 = d2min; d1 + d2 < bestLen; d2++) {
      if (phase2(d1, d2, urToDf, urfToDlf, frtoBr % 24, parity, last)) {
        best = Array.from(path.subarray(0, d1 + d2));
        bestLen = d1 + d2;
        if (onBest) onBest(bestLen, spent);
        if (stopAt !== undefined && bestLen <= stopAt) stop = true;
        return;
      }
      if (stop) return;
    }
  }

  function phase1(depth: number, togo: number, flip: number, twist: number, slice: number, last: number): void {
    if (++spent > nodeBudget) {
      stop = true;
      return;
    }
    if (togo === 0) {
      if (dist1(flip, twist, slice) === 0 && (depth === 0 || !IN_MOVES2[path[depth - 1]])) {
        startPhase2(depth);
      }
      return;
    }
    if (dist1(flip, twist, slice) > togo) return;
    const next = NEXT1[last];
    for (let k = 0; k < next.length; k++) {
      const m = next[k];
      path[depth] = m;
      phase1(
        depth + 1,
        togo - 1,
        T.flipMove[flip * 18 + m],
        T.twistMove[twist * 18 + m],
        T.sliceMove[slice * 18 + m],
        (m / 3) | 0,
      );
      if (stop) return;
    }
  }

  for (let d1 = 0; d1 < bestLen && !stop; d1++) {
    phase1(0, d1, flip0, twist0, slice0, 6);
  }
  return { moves: best, nodes: Math.min(spent, nodeBudget) };
}

export function movesToString(moves: number[]): string {
  return moves.map(moveName).join(' ');
}
