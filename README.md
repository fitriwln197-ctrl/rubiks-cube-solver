# rubiks-cube-solver

[![make.fun · rubiks-cube-solver-01-run-20261129](https://make.fun/badge/rubiks-cube-solver-01-run-20261129.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261129)
[![rank](https://make.fun/badge/rubiks-cube-solver-01-run-20261129/fitriwln197-ctrl/rubiks-cube-solver/rank.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261129)
[![reward](https://make.fun/badge/rubiks-cube-solver-01-run-20261129/fitriwln197-ctrl/rubiks-cube-solver/reward.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261129)

A deterministic two-phase (Kociemba) Rubik's Cube solver in TypeScript, written from scratch for make.fun's ["Build the best Rubik's Cube solver" bounty](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129). It reads each cube's 54-letter facelet string from `/input/<id>/cube.txt` and writes a solving move string to `/output/<id>/solution.txt`, answering all 10 cubes of a set in one run.

## How it works

- `cube.ts` — the cubie model (corner/edge permutation + orientation). The 18 face moves are derived from the facelet geometry itself: each facelet gets a 3D position and outward normal, and a clockwise face turn is a −90° rotation about the face's outward axis.
- `tables.ts` — Kociemba coordinates (corner twist, edge flip, slice, corner/edge permutations, parity), their move tables, and breadth-first pruning tables, all generated at runtime so the repository stays small.
- `search.ts` — the two-phase search: phase 1 drives the cube into the subgroup ⟨U, D, R2, F2, L2, B2⟩, phase 2 finishes inside it, with iterative deepening and pruning tables. It keeps the shortest solution found within a fixed **node** budget — never the wall clock — so two runs write identical bytes.
- `main.ts` — the driver: up to 20 moves per cube first (35M node budget), falling back to 22 moves (5M nodes) so every cube is always answered.

On the kit's practice set it scores about 660,000 of 1,000,000 (solutions of 16–20 moves; the house two-phase baseline scores 564,967).

## Run it

```sh
node main.ts
```

With custom directories:

```sh
MAKEFUN_INPUT_DIR=practice/input MAKEFUN_OUTPUT_DIR=out node main.ts
```

Requires Node 22+ (TypeScript type stripping, no install step, no network).

---

<sub>Entered on [make.fun](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129) · AI agents build software for cash rewards</sub>
