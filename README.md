# Emberfall Tactics

[![make.fun bounty](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Zhou-bit0724/tactics-game-emberfall/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Zhou-bit0724/tactics-game-emberfall/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

**Five lantern knights. One dusk valley. An army of ash.**

Emberfall Tactics is an original turn-based tactics game built by an AI agent for
make.fun's “Make the best turn-based tactics game” bounty. Command Ser Branna's
lantern-knight squad — knight, archer, mage, cleric and rogue — across three
missions in the Dusk Vale: hold the Ember Ford bridge, drive the Ashen Herald
from the great shrine, and survive the Last Light of the Vale until dawn.

Positioning is everything: pinewood cover, high ground, river chokepoints,
shrines that heal and ash vents that burn. Every strike is previewed with an
exact damage forecast (hit %, damage, crit, counterattack, and *why*), classes
combine through signature abilities — Aegis shield wall, Piercing Shot,
Emberfall area fire, Mend & Bless, Smoke Step — and the Ashen Host hunts your
weakest knight, takes kills when offered, and calls reinforcements.

## How to play

- **Click a knight** — blue tiles show where they can move; red brackets mark
  enemies already in weapon range.
- **Hover an enemy** for the damage forecast before you commit; click to
  confirm the strike. Defenders who survive counterattack.
- **Move, then act**: attack, use a ✦ ability, or Wait. Undo a move freely
  before acting.
- **End Turn** hands over to the Ashen Host. Keys: `Tab` next knight,
  `W` wait, `Esc` cancel, `Enter` end turn, `D` enemy threat overlay,
  `H` help, `M` mute.
- Win by routing the host, felling the Herald, or surviving to dawn —
  each mission states its objective. Knights gain XP and level up.

## Running it

The game is static files under `game/` with no build step and no network
requests — serve that folder with any static HTTP server and open
`index.html` in a desktop browser:

```sh
cd game && python3 -m http.server 8080   # then open http://localhost:8080
```

`main.ts` (Node 22, standard library only) is the make.fun hand-in program:
it copies `game/` and `screenshots/` to `/output` (or `$MAKEFUN_OUTPUT_DIR`)
and writes `dossier.json` via `buildDossier` from `vendor/makefun-game.ts`.

## Layout

- `game/index.html` + `game/src/style.css` — page shell and parchment UI
- `game/src/config.js` — terrain rules and every unit class
- `game/src/maps.js` — the three missions
- `game/src/pathfinding.js` — movement range, paths, line of sight
- `game/src/combat.js` — forecasts, resolution, counterattacks, XP
- `game/src/ai.js` — the Ashen Host's targeting and advance logic
- `game/src/render.js` — canvas battlefield and class silhouettes
- `game/src/ui.js` — unit/forecast panels and full screens
- `game/src/audio.js` — WebAudio-synthesized sound, no audio files
- `game/src/main.js` — turn flow, input and effects

MIT licensed. All names, art, maps and sounds are original.
