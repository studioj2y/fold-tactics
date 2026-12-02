---
name: ironstack-juice-audio
description: Use when implementing combat animations, movement tweens, hit-stop, camera shake, papercraft confetti/smoke VFX, UI feedback, or Web Audio sound effects in src/render/, src/audio/, or src/ui/.
---

# IronStack Papercraft Kinetic VFX & Procedural Audio (v1.0)

## Overview
Snappy tabletop papercraft feedback without compromising **pure core determinism** (`src/core/`): `applyCommand()` resolves game state immediately while `PaperFxPool` (`src/render/PaperFxPool.ts`), lightweight stationery UI transitions, and future `src/audio/` procedural sound effects deliver warm tabletop kinetic impact.

## When to Use
- Implementing unit hop/move arcs, turret recoil, layered cream muzzle puffs, fluttering die-cut confetti scraps (`PaperFxPool.ts`), or stationery card pop/stamp press animations (`src/style.css`).
- Creating `src/audio/` Web Audio sound effects or HUD audio toggles.
- **Do NOT use** for `GameState` mutation logic or cutout texture pipeline (`ironstack-tactics-core` / `ironstack-voxgen-render`).

## Core <-> Presentation Decoupling
- `applyCommand()` mutates zero DOM/Three state and returns deterministic `GameState` + `DomainEvent[]`.
- `SceneRenderer.setMatchState()` detects unit displacement for automatic hop arcs (`fxPool.triggerMoveHop`), while `App.tsx` triggers combat recoil, muzzle puff, and lethal confetti bursts via `renderer.triggerCombatFx(...)` on `Attack` resolution.
- Idle unit motion (weighted rock `±1.2°`, stepped `INF` squad march bob, `GUN` hover oscillation + dynamic ground shadow scale, `acted` warm kraft dim `0xB4A28C`) lives purely inside `SceneRenderer.start()` without mutating core state.

## Exact Papercraft VFX Specs

| Effect | Pop-Up Diorama Implementation | Forbidden |
| :--- | :--- | :--- |
| Move Hop | Parabolic vertical jump arc (`~280ms`, `yLift` curve) with linked ground shadow squash | Teleporting silently or rebuilding full stage per frame |
| Attack Recoil & Puff | Attacker backward kick (`220ms`) + 3 expanding `#FBF7F0` ivory circular cardstock smoke clouds drifting upward along barrel vector | Multi-second blocking cutscenes or neon laser additive bloom |
| Destroy Confetti | `10` rotated matte cardstock scraps in defender `PAPER_PALETTE.factions[faction]` + `#F4EBDD` fluttering radially with gravity & flutter spin (`480ms`) | Pure black particles, soft Gaussian blur explosions |
| Actionable Production | Actionable `factory` emits rising 3-stage `prop_smoke_puff` disks; actionable `airport` gently oscillates `prop_radar_dish` | Obscuring unit visibility on same tile |
| Water / River Flow | `HexBoardMeshBuilder.ts` builds dual-phase downstream double-V ripples + scalloped shoreline foam & tide strips animated via `updateRiverAnimItems()` (`skipGtao = true`) across `match` / `diorama` / `catalog` | High-frequency noise flicker triggering G-Buffer outlines |
| Crease Hinge Unfold | Bottom-crease rotation (`-85° -> 0°`, `8%–12%` spring overshoot + `2` micro-quivers over `~650–800ms`, staggered `35–60ms`) for newly spawned/raised cardstock pieces (CO vehicle sortie, Dolly raised mountain, Cog factory mobilization) | Uniform `0 -> 1` rubbery scale-pop or alpha fade-in |
| Paper Weather & Mood | Sparse, slow die-cut paper weather bits (slanted rain strips, soot flecks, thunder flash mood shift, `skipGtao = true`) paired with smooth key/fill tint interpolation | Fullscreen translucent wash filters |
| Stationery UI Feedback | `220–280ms cubic-bezier(.34,1.56,.64,1)` card pop (`action-menu`, `modal-card`, `settings-drawer`, non-blocking `turn-toast`), red rubber stamp `-1.5°` confirm tilt | Sluggish fades > 400ms or jarring screen-wide shake that blurs text |

## Procedural Web Audio Contract (`src/audio/`)
- Synthesize crisp **diesel-punk × tactile tabletop** SFX via native `AudioContext` (`OscillatorNode`, `BiquadFilterNode`, cached noise `AudioBuffer`) without external MP3 dependencies.
- **Autoplay Compliance**: Lazily instantiate/resume `AudioContext` inside the first `pointerdown` or `keydown` handler and guard `typeof AudioContext !== 'undefined'`.
- **Sound Palette**: `move_tread` / `move_walk` (lowpass `sawtooth`), `fire_cannon` / `fire_rocket` (pitch drop + bandpass burst), `explode` (sub-bass drop + parchment flutter burst), `ui_stamp` (crisp tactile paper tap).
- **Warm Paper Foley (`xikhar/papercraft` `sound.md`)**: Keep paper unfold/flap/banner-slide noise warm (`>= 80%` spectral energy below `1.5–1.6 kHz` via lowpass/bandpass filtering, sparse `>= 0.5s` per gesture, never harsh high-frequency white hiss); see `../../skills_archive/xikhar-papercraft/skills/papercraft/references/sound.md` and `assets/lib/paper-sound.js`.

## Verification
After adding VFX or audio hooks, run `npx.cmd playwright test --reporter=list` (ensuring `0` `console.error` / `pageerror` in headless Edge) and visually inspect `qa/screenshots/*.png`.
