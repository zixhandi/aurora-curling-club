[![make.fun · best-curling-game-20261228-2125](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/zixhandi/aurora-curling-club/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/zixhandi/aurora-curling-club/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)

# Aurora Curling Club — 4 ends, 48 stones, sweeping physics, hammer rule, 3 AI levels: out-draw the house

An original, fully offline curling game built for the make.fun free
bounty "Make the best curling game" (best-curling-game-20261228-2125).
Open `game/index.html` in any desktop browser — no build step, no
network, no external assets; all art is Canvas-drawn and all sound is
synthesized with WebAudio.

You skip the red team against a planning AI over **4 ends** (plus
extra ends while tied), **6 stones per team per end** — 48 stones in
regulation. The first screen is the match itself: thrower at the hack,
predicted-path dots on the ice, scoreboard, sheet map, power bands.

## The match

- **Hammer rule**: the hammer (last stone) passes to the team that did
  not score; a blank end keeps the hammer. You start with it.
- **Scoring**: only the team with the closest stone to the button
  scores, 1 point per stone beating the opponent's best. Counting
  stones get a gold ring and a distance label (e.g. `0.35m`).
- **Free guard zone**: during the first 4 stones of an end, opponent
  guards between the hog line and the house (dashed orange ring)
  cannot be knocked out of play — a violation restores the guard and
  removes the delivered stone instead. The AI knows and obeys it.
- **Hog line**: a delivered stone that stops short of the hog line
  without touching another stone is removed. Sidelines and the back
  line remove stones at once.
- **Extra ends**: tied after 4 ends, play extra ends until someone
  scores. Win screen shows the trophy, final score and ends table.

## Physics you can feel (measured in self-tests)

- **Friction**: 1.5 m/s² on unswept ice; a draw to the tee needs
  ≈8.3 m/s (power ≈46 on the guard/draw/takeout-banded power bar).
- **Curl**: spin bends the stone sideways, biting harder as it slows —
  a full draw curls **1.01 m** left (CCW) or right (CW) from a
  straight release; the aim preview dots come from the same simulator,
  so the bend you see is the bend you get.
- **Sweeping**: two sweepers run with your stone. Full sweeping cuts
  friction **22%** and halves the curl: the same draw travels
  **2.98 m farther** and curls 0.43 m instead of 1.01 m. Sweep to save
  a light stone, ease off to avoid sailing through the house.
- **Collisions**: equal-mass elastic hits with restitution 0.9,
  tangential drag and spin transfer — takeouts, raises and freezes
  all behave like granite on granite.

## The AI skip

The AI plans like a skip: it generates candidate draws (button,
front/back of house, out-count spots), centre and corner guards, and
takeouts on your stones, **simulates every candidate with the real
physics**, scores the resulting sheet, and plays the best — then adds
execution error by level. **3 levels** (D to change): Rookie, Club,
Pro. In headless self-tests Pro beat Rookie 4 matches to 0, and
Pro-vs-Pro matches produced 1–4 point ends and extra-end deciders.
The AI's called shot is shown while it aims, and it sweeps its own
draws when they are light.

## How to play

- **Aim**: mouse or ← → · **Power**: ↑ ↓ or mouse wheel, then hold
  **Space / mouse** to charge and release to throw
- **Spin**: Q = counter-clockwise (curls left), E = clockwise (right),
  or click the spin indicator
- **Sweep**: while your stone slides, hold Space / mouse (or scrub the
  mouse fast)
- **P** pause · **R** restart match · **D** AI level · **M** mute ·
  **H** help

Keyboard alone plays the whole match; mouse alone does too.

## Files

| File | Job |
| --- | --- |
| `game/index.html` | page shell, loads the classic scripts |
| `game/src/rink-geometry.js` | sheet dimensions, teams, match constants, seeded RNG |
| `game/src/physics-friction-collision-curl.js` | friction, curl, collisions, removals, shot simulator |
| `game/src/sweeping.js` | sweep intensity and sweeper placement/animation |
| `game/src/scoring-ends-hammer.js` | match flow, throw order, hammer, free guard, scoring |
| `game/src/ai-opponent-strategy.js` | candidate generation, sheet evaluation, 3 AI levels |
| `game/src/audio-synth.js` | synthesized WebAudio sound bank |
| `game/src/arena-render.js` | stands, crowd, banners, ice, stones, curlers |
| `game/src/hud-scoreboard.js` | score bar, scoreboard, sheet map, power/sweep bars, trophy |
| `game/src/main.js` | input, game loop, camera, screenshot poses |
| `main.ts` | copies `game/` + `screenshots/` out and writes `dossier.json` |
| `vendor/makefun-game.ts` | make.fun kit library, copied unchanged |

## Screenshots

Eight real renders of the game's own code at 1600×1000 PNG
(`?shot=cover|aim|sweep|house|takeout|scoreboard|laststone|victory`
poses build real match states, then freeze one frame; rendered
headlessly with @napi-rs/canvas because no browser is available on
the build machine; PNGs are palette-quantized to 256 colours so all
eight fit the dossier size cap):

1. `01-cover.png` — end 3, full sheet: thrower and stone in the
   foreground, predicted path, house with counting stone, scoreboard,
   sheet map.
2. `02-aim-power-spin.png` — charging a draw: angle/power/spin
   readouts, guard/draw/takeout power bands, protected AI guard.
3. `03-sweeping.png` — two sweepers scrubbing at 92% intensity,
   sweep meter, stone speed, house ahead.
4. `04-house-counting.png` — house close-up: counting stones with
   gold rings and distance labels, guards, hog/back lines.
5. `05-takeout.png` — AI takeout removing the counting red stone.
6. `06-scoreboard.png` — match scoreboard after end 3 (YOU 5–2 AI),
   hammer passing to AI.
7. `07-last-stone.png` — end 4 hammer stone, YOU 3–4 AI: draw inside
   0.45 m to steal the match.
8. `08-victory.png` — trophy screen, final 7–3, ends table, confetti.
