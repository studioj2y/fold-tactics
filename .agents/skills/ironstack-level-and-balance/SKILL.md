---
name: ironstack-level-and-balance
description: Use when designing, editing, reviewing, or balancing skirmish maps, campaign missions, unit stats, CO modifiers, or damage tables in assets/maps/, src/data/, or docs/GDD.md.
---

# IronStack Tactical Level Design & Balance

## Overview
Every skirmish map, campaign mission, and unit tuning pass must obey **AWBW tactical pacing math**, **`GDD.md` §7 Sprite-Stack readability limits**, and **automated validation** via `npm.cmd run audit:map` before manual testing.

## When to Use
- Creating or editing JSON maps in `assets/maps/`.
- Adjusting unit costs, movement tables, terrain costs, CO modifiers, or damage matrices in `src/data/`.
- Designing campaign objectives, Boss mechanics, or S/A/B/C rank thresholds.
- **Do NOT use** for Three.js voxel geometry or shaders (use `ironstack-voxgen-render`).

## Skirmish Map Hard Constraints (`GDD.md` §7.1 + AWBW)

| Rule | Quantitative Threshold | Audit Code |
| :--- | :--- | :--- |
| No Turn-1 Factory Rush | Shortest `TREAD` distance between opposing `factory` tiles `>= 12` | `FACTORY_RUSH_DISTANCE` (`ERROR`) |
| No Center Factory Snowball | Zero neutral `factory` (`&`) within Manhattan distance `<= 2.5` of center | `CENTER_NEUTRAL_FACTORY` (`ERROR`) |
| Compensate First-Turn Advantage | Symmetric PvP gives P2 `+1,000G`, closer neutral city, or extra starter unit | `FTA_UNCOMPENSATED` (`WARN`) |
| 3-Second Sprite-Stack Readability | Contiguous runs of `layerHeight >= 16` terrain (`mountain`, buildings) `<= 3` tiles | `OCCLUSION_WALL` (`WARN`) |
| Anti-Indirect Stalemate (3+ Routes) | Every bridge/chokepoint has an alternate bridge OR `HOVER`/`EXO`/`pipe_seam` flank | `CHOKEPOINT_NO_FLANK` (`WARN`) |
| Air & Tower Caps | No starting pre-owned `airport` (`P`/`p`); `com_tower <= 3` per side (`<= 6` total) | `STARTING_AIRPORT` / `COM_TOWER_CAP` |
| Capture Pacing & Economy | Safe D1–D2 home cities, contested D3–D5 front cities; `LEV` (`25,000G`) `>= 1.5×` daily income | Reported in `metrics` |
| CO Vehicle Spawn Space | Ensure at least 1 walkable adjacent tile next to each `hq` for free Turn-1 CO spawn | Map review check |

## Campaign & Numerical Balance Rules
- **3-Beat Mission Arc**: Turns 1–3 introduce new threat/unit safely; midgame contests key facility/flank/switch (`drawbridge`, `pipe_seam`, missile silo); endgame rewards coordinated CO/Tag push.
- **Boss / Megastructure Rule**: Boss parts (`rail_cannon` engine/boiler/turret) take damage using the defender `LEV` column (`GDD.md` §7.4) and always telegraph AoE bombardment on the map 1 full turn before firing.
- **S/A/B/C Scoring (`300` pts)**: `Speed` (`100`, `-5`/day over par) + `Power` (enemy value destroyed vs own loss ratio) + `Technique` (average attack efficiency & kill rate); `S >= 280`, `A >= 250`, `B >= 200`.
- **Data-Driven Tuning**: All numerical changes belong in `src/data/` (`units.ts`, `terrain.ts`, `damage.ts`, `cos/`); inspect dominant strategies (`HOV` on river-heavy maps, `WLK` in dense forest, `claudia`/`klein` discount caps) across 3000–25000G cost brackets.

## Mandatory Verification Workflow
Run the automated auditor via npm (`vite-node`) for every new or modified map JSON:

```powershell
npm.cmd run audit:map -- assets/maps/twin_crossings.json
```

Any `ERROR` fails CI/verification (`exit 1`); every `WARN` on a `skirmish` map must be fixed before finalizing (`mode: "campaign"` intentionally permits asymmetrical enemy bases while still enforcing `OCCLUSION_WALL`).

## Rationalizations to Reject

| Excuse | Reality |
| :--- | :--- |
| "A central neutral factory makes mid-map exciting." | Whoever moves first/captures `&` doubles production mid-field and snowballs unrecoverably. |
| "Put one bridge over an impassable chasm so artillery duels matter." | Single chokepoints without `HOVER`/`EXO`/`pipe_seam` flanks lock games into 20-turn indirect stalemates. |
| "A 5-tile mountain ridge looks epic." | At 40° Sprite-Stack pitch, `>= 4` contiguous `layerHeight >= 16` tiles hide units behind them. |
| "We'll eyeball fairness after playtesting." | Running `npm.cmd run audit:map -- <file>` takes <1s and mathematically proves `TREAD` rush, `INF` capture timing, and flank routes. |
