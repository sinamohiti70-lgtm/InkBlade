# Inkblade

A first-person sword game built with Phaser 3, TypeScript and Vite.

## Run locally

Use Node.js 22.12 or later and npm. Development and preview servers listen on localhost by default.

```sh
npm ci
npm run dev
```

## Choose a mode

- **Endless** starts with the Apprentice. One clean hit defeats either fighter. Each victory brings a new opponent and adds one to your score.
- **Single duel** lets you preview all seven fighters and their home arenas with the arrows or diamonds. Choose **Fight** to face one opponent. Four clean cuts empty their health bar. Each cut stays on the body as it moves, and only the final cut splits the figure. A single unblocked enemy attack defeats you. After victory or defeat you can rematch, choose another opponent or return to the main menu. Single duels leave your endless record unchanged.

## Controls

Each new opponent waits for your first stroke. Drag with the primary mouse button or one finger at least 4.5% of the screen’s shorter side. Even a miss starts the exchange. A tap leaves the opponent waiting.

Watch for the gleam as the sword rises. Cross the moving edge at a steep angle, then lift and draw a new stroke through exposed anatomy. A shallow block can slip. Your line can block immediately and protects for 300 ms. Attacks land after 350 ms, giving the opponent time to intercept or move. Ink recharges after 200 ms of rest.

The **Attack bar** switch on the main menu is on by default. The bar fills across the top of the screen during a live swing and turns gold in the final 100 ms before impact. A centered block at 75° or steeper in that window refunds 5 ink. A slip slows the bar along with the blade. A parry or canceled swing clears it.

An opponent can break off a swing to cover a foot or catch a body cut. A white clash signals their block. Watch for a new windup before parrying. Even a skilled opponent can misread a stroke, and a successful parry still gives you a counter opening.

**P** or **Escape** pauses and resumes. **R** or **Enter** retries after the match ends. Rotation and focus loss pause the duel. Best score, attack bar, music, effects, mute and reduced motion are stored locally.

## Verify

```sh
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run test:browser
npm run preview
```

The browser suite starts its own preview server on port 4193, tests the production build and saves screenshots in `artifacts/`. It uses real-time mouse and emulated touch input plus a fixed-clock parry replay. The production build generates a versioned service worker from the local files in `dist/`. Open preview online once before testing offline reload or installation. Development mode does not register the service worker.

## Tune and reproduce

- `T.duelHealth` in `src/tuning.ts` sets the number of clean cuts required in a single duel. `src/cuts.ts` clips each mark to its hit collider and stores it in local coordinates so it follows the fighter.

- `src/tuning.ts` holds combat defaults, timings, angle thresholds, ink economy, reaction speeds and style weights. Distances use 1,000 units per viewport short side. Times are milliseconds. The guard speeds up over the first few kills. A rushed defense has a 24% chance of hesitation at the start, 12% after five kills and a 6% floor. The seeded decision is made once per threatening stroke. The blade must reach the stroke to stop it.
- `src/game.ts` runs the 120 Hz simulation independently of Phaser. `src/geometry.ts` handles swept blade and capsule contacts. The colliders and the artwork share `src/rig.ts`. `src/ai.ts` plans each chain from the run seed and encounter.
- Each encounter logs its seed, zero-based index and opponent. Append `?seed=235` to replay the same choices. Add `&renderer=canvas` or `&renderer=webgl` to request a renderer. The default prefers WebGL and falls back to Canvas on software drivers.
- Scenery, brush lettering, characters and effects are rendered independently. The reference PNG is never loaded. The Sound plugin generated the original music, ambience and effects. The game uses edited local MP3s. `src/sound.ts` lists paths and loop lengths. Music layers share a 36-second loop, wind loops every 18 seconds, and missing files fall back to silence.
