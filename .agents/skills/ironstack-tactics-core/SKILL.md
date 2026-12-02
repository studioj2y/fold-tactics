---
name: ironstack-tactics-core
description: Use when implementing or modifying gameplay rules, turn state, pathfinding, fog of war, CO powers, Tag Power, replay serialization, or AI decisions in src/core/ or src/data/.
---

# IronStack Tactics Core & AI Architecture

## Overview
All game rules in `src/core/` run as a **pure, immutable TypeScript state machine** (`athena-crisis` pattern): zero DOM, zero Three.js, zero `Math.random()`, zero `Date.now()`. Every action flows through a single `applyCommand(state, cmd) -> { state, events }` reducer so Vitest, replays, undo, Fog of War, and AI search share one deterministic source of truth.

## When to Use
- Implementing movement, Dijkstra pathfinding, capture, repair, join, supply, transport, battle resolution, victory/loss, CO hooks, or Tag Power in `src/core/`.
- Building AI opponents in `src/ai/`.
- **Do NOT use** for Three.js meshes, shaders, tweens, screen shake, or Web Audio (use `ironstack-voxgen-render` or `ironstack-juice-audio`).

## Hard Architectural Contract

| Boundary | Rule | Violation Symptom |
| :--- | :--- | :--- |
| Purity (`AGENTS.md` #1) | `src/core/` & `src/ai/` import zero DOM, Web Audio, or `three` | Vitest Node tests break |
| Single Seeded PRNG | Use `createRng(state.rngState)` (`src/core/rng.ts`); write updated `rng.getState()` back | Non-reproducible replays / luck tests |
| Strict Immutability | Never mutate `state`, `tiles`, `units`, or `players`; return new references | Corrupted AI lookahead / undo |
| Zero Presentation State | Never store animation timers, pixel coords, particles, or sounds on `GameState`/`UnitState` | Desynced replays & bloated snapshots |
| CO Hooks Injection | Put CO abilities in `CoHooks` (`src/data/cos/`), not `if (coId === ...)` branches in combat | Unmaintainable CO spaghetti |

## Domain Command & Event Pattern
Keep combat and turns synchronous (`< 1ms`) and emit events for the render/audio queue:

```ts
export type DomainEvent =
  | { readonly type: 'UnitMoved'; readonly unitId: string; readonly path: readonly Coord[] }
  | { readonly type: 'UnitAttacked'; readonly attackerId: string; readonly defenderId: string; readonly damage: number; readonly counterDamage: number }
  | { readonly type: 'UnitDestroyed'; readonly unitId: string; readonly pos: Coord; readonly unitType: UnitTypeId }
  | { readonly type: 'TileCaptured'; readonly pos: Coord; readonly owner: number }
  | { readonly type: 'PowerActivated'; readonly playerIndex: number; readonly coId: CoId; readonly kind: 'cop' | 'scop' | 'tag' };

export function applyCommand(
  state: GameState,
  cmd: Command
): { readonly state: GameState; readonly events: readonly DomainEvent[] } {
  const rng = createRng(state.rngState);
  // Resolve rules immutably using rng.nextInt(...)
  return { state: { ...nextState, rngState: rng.getState() }, events };
}
```

## Non-Negotiable Rules Checklists (`COMMANDERS.md` §1 & `GDD.md` §6.2)
- **CO Vehicles**: Free spawn beside `hq` on Turn 1; cannot capture, join, or board transports. Only alive Primary CO applies army-wide D2D. Destroying a CO vehicle immediately disables its D2D, halves that CO's `energy`, and swaps Secondary -> Primary if Primary died; rebuildable at `hq` after `2` days (`8k -> 12k -> 16kG`, `acted: true`).
- **Power Conditions**: COP/SCOP requires that CO's vehicle on board; Tag Power requires **both** CO vehicles on board and both SCOP gauges full.
- **Tag Power Extra Turn**: Swaps Secondary -> Primary, turns on Secondary SCOP (ending first-turn SCOP), refreshes **all** units (including first-turn builds), preserves capture progress, **skips** income/repair/air-fuel burn, **does not increment `day`**, and clears/escalates used CO star thresholds (`+20%`/star, cap `+100%`) after the extra turn.

## Stateless AI Loop (`dionysus` Pattern)
In `src/ai/`, compute one highest-priority `Command` from current `GameState`, apply via `applyCommand`, and re-evaluate from scratch on the next state (handles cleared `pipe_seam` or dead bridge blockers dynamically without stale plans):
1. `ActivatePower` (when SCOP/Tag swings lethal value trade or finish-capture)
2. Finish partial `Capture` on HQ / factory / tower / city
3. Favorable value-trade `Attack` (expected `targetValueLost - selfCounterValueLost > 0`, prioritize CO vehicles & indirect threats)
4. Opportunistic `Capture` / `Build` (keep infantry count healthy; guard `hq`)
5. Advance `Move` toward contested facilities or frontline centroid; `EndTurn` when exhausted.

## Rationalizations to Reject

| Excuse | Reality |
| :--- | :--- |
| "Just `Math.random()` for the prototype luck roll." | `rngState` and `createRng` (`src/core/rng.ts`) already exist; `Math.random()` breaks replay determinism. |
| "Put `animProgress` on `UnitState` to save writing a render map." | Mixing UI frame state into `GameState` corrupts AI search copies, undo, and JSON diffs. |
| "Tag extra turn can reuse `EndTurn` income/fuel logic." | GDD §6.2 explicitly forbids income, repair, air-fuel burn, and `day++` on the extra turn. |
