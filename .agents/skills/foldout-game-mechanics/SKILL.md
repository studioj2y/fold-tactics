---
name: foldout-game-mechanics
description: 20 game design mechanics adapted from luisMDev/game-mechanics-skill (originally by Gogna @gognaa) for Foldout Tactics. Use when designing or reviewing levels, War Room rules, Volume II bosses, Map Workshop features, combat loops, or defeat/retry UX.
---

# Foldout Tactics — 20 Game Mechanics Design Checklist

> Adapted from [luisMDev/game-mechanics-skill](https://github.com/luisMDev/game-mechanics-skill) (original 20 mechanics by **Gogna / @gognaa**, packaged by **LuisMDev**).

## Usage Protocol (Before Adding Any Mechanic)

1. Audit what Foldout Tactics already implements below before proposing redundant systems.
2. Pick **1–3 high-leverage mechanics** per feature or level rather than cramming all 20.
3. Explicitly check every proposal against its **Common Mistake** and against **pure determinism (`src/core/` zero DOM, zero `Math.random`)** + **20 Tactical Puzzles stability (`mode === 'puzzle'`)**.

## Foldout Tactics Coverage Map

| # | Mechanic | Status in Foldout Tactics | Common Mistake Guardrail |
| :-: | :--- | :--- | :--- |
| 1 | **Risk and Reward** | Implemented (`computeRiskRewardBounty`: bold capture/kill inside Enemy Danger Zone awards +300G/+500G; snow/ice & flank routes) | Safe route must remain winnable; danger must be visible (`T` Danger Zone) before committing. |
| 2 | **Press Your Luck** | Partial (Seven dice CO Power; future Endless War Room streak) | Never auto-bank; player must own the risk decision. |
| 3 | **The Combo Meter** | Implemented (`TacticalChain`: same-turn destroy/capture/breach/heavy-hit chain ×2/×3/×4+ with ascending chime + CO morale) | Resets each turn; same unit cannot infinitely farm one cheap action; puzzle mode visual-only. |
| 4 | **Perfect Timing** | Intentionally omitted | Real-time QTE breaks deterministic turn-based tactics & accessibility. |
| 5 | **Pick One of Three** | Candidate for future Endless/Roguelite War Room | Never create one strictly dominant pick. |
| 6 | **Synergy** | Implemented (Dual Tag CO bonds +10%–20%, CO D2D × unit kit combos) | Allow exciting combos without trivializing every counter. |
| 7 | **Hard Counters** | Implemented (12×12 matchup matrix + pointy-top hard ZOC) | Counters must create mixed-arms puzzles, not instant auto-wins. |
| 8 | **One Resource, Two Uses** | Implemented (Funds = production vs city repair; CO Energy = early COP vs SCOP/Tag) | Never refill energy for free over idle turns. |
| 9 | **Telegraphed Danger** | Implemented (Danger Zone `T`, Rail Boss 1-turn telegraph, Closing Frontline 1-day warning) | Distinct visual cues per threat type. |
| 10 | **The Power Spike** | Implemented (COP/SCOP/Tag Cut-In + 3D energy pillar + optical bloom pulse) | Keep spikes earned via combat so baseline tension stays crisp. |
| 11 | **The Comeback** | Implemented (`computeUnderdogChargeMultiplier`: transparent +25%/+40% CO charge when trailing by 30%/50% army value) | Never secretly nerf the leader; fade automatically once caught up; grant opportunity, not free victory. |
| 12 | **The Closing Space** | Implemented (Optional War Room rule `closingFrontline`: Day 5+ shrinking soot ring with 1-day telegraph, non-lethal `-15 HP` floor at `10 HP`) | Never let the zone outpace tactical combat or auto-kill units directly. |
| 13 | **So Close** | Implemented (`computeMatchCloseProgress` defeat bar + personal best marker on defeat banner) | Never fake proximity; always compute true objective progress. |
| 14 | **Instant Retry** | Implemented (`R` key & 1-click button on defeat banner & puzzle HUD; in-memory state reset `< 100ms`) | Never gate retry behind unskippable death animations or menu hops. |
| 15 | **The Surprise Reward** | Intentionally limited (Seven dice only) | Avoid loot-box randomness in deterministic tactical combat. |
| 16 | **Race Your Ghost** | Adapted (`bestProgressStorage`: per-map Personal Best pin on So Close bar & S-rank day targets) | Compare against player's own best attempt, not unreachable world records. |
| 17 | **The Hidden Shortcut** | Implemented (`EXO` pipe-seam breaching, `HOV` river flanking; Volume II drawbridges/sluices) | Always telegraph shortcuts with clear visual clues. |
| 18 | **Tension and Release** | Implemented (Campaign battle → 12 Interlude tea skits → briefing → next clash → Boss climax) | Keep quiet interlude breathing room between intense maps. |
| 19 | **Tools That Open the World** | Implemented (Progressive unit & CO unlocks across Volume I chapters) | Every unlocked unit/CO must remain broadly useful across skirmish & replays. |
| 20 | **Systems That Collide** | Candidate for Volume II expansion (weather × terrain × fire/water/bridge interactions) | Write global rules rather than one-off map scripts; never block clever emergent solves. |
