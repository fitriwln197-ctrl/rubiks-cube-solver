// Entry point: solves every cube of a set in one run.
//
//   node main.ts            (reads /input, writes /output; or the
//                            MAKEFUN_INPUT_DIR / MAKEFUN_OUTPUT_DIR env dirs)
//
// For each cube it first searches for a solution of at most 20 moves within
// a fixed NODE budget; if none is found it falls back to at most 22 moves
// with a smaller fixed budget (a 21-22 move solution is always found
// quickly). The search never reads the wall clock, so two runs write
// identical bytes. A cube is never left unanswered: in the (never observed)
// case both attempts fail, an empty solution is written for it.

import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fromFacelets, moveName } from './cube.ts';
import { buildTables } from './tables.ts';
import { solveCube } from './search.ts';

/** Node budget for the main (at most 20 moves) attempt, per cube. */
const BUDGET_MAIN = 35_000_000;
/** Node budget for the fallback (at most 22 moves) attempt, per cube. */
const BUDGET_FALLBACK = 5_000_000;
/** Stop improving a cube once a solution this short is found. */
const STOP_AT = 16;

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const T = buildTables();
for (const id of readdirSync(I).sort()) {
  const facelets = readFileSync(join(I, id, 'cube.txt'), 'utf8').trim();
  const cube = fromFacelets(facelets);
  if (cube === null) throw new Error(`${id}/cube.txt names no cube`);
  let r = solveCube(cube, T, { maxLength: 20, nodeBudget: BUDGET_MAIN, stopAt: STOP_AT });
  if (r.moves === null) {
    r = solveCube(cube, T, { maxLength: 22, nodeBudget: BUDGET_FALLBACK });
  }
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), (r.moves ?? []).map(moveName).join(' ') + '\n');
}
