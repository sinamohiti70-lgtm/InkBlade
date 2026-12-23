# Inkblade

An endless first-person ink duel built with Phaser 3, TypeScript and Vite. Each duel ends in one clean hit. Your score is the number of opponents defeated.

## Run locally

Use Node.js 22.12 or later and npm. Development and preview servers listen on localhost by default.

```sh
npm ci
npm run dev
```

Click **Duel**. Drag with the primary mouse button or one finger. Cross a moving edge at a steep angle, then lift and draw a new stroke through exposed anatomy. A shallow block can slip. Watch for another windup before countering. Ink lasts 300 ms and recharges after 200 ms of rest. A centered block at 75° or steeper in the last 100 ms refunds 5 ink.

**P** or **Escape** pauses and resumes. **R** or **Enter** retries after defeat. Rotation and focus loss pause the duel. Best score, music, effects, mute and reduced motion are stored locally.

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

- `src/tuning.ts` holds combat defaults, timings, angle thresholds, ink economy, reaction speeds and style weights. Distances use 1,000 units per viewport short side. Times are milliseconds.
- `src/game.ts` runs the 120 Hz simulation independently of Phaser. `src/geometry.ts` handles swept blade and capsule contacts. The colliders and the artwork share `src/rig.ts`. `src/ai.ts` plans each chain from the run seed and encounter.
- Each encounter logs its seed, zero-based index and opponent. Append `?seed=235` to replay the same choices. Add `&renderer=canvas` or `&renderer=webgl` to request a renderer. The default prefers WebGL and falls back to Canvas on software drivers.
- Scenery, brush lettering, characters and effects are rendered independently. The reference PNG is never loaded. The Sound plugin generated the original music, ambience and effects. The game uses edited local MP3s. `src/sound.ts` lists paths and loop lengths. Music layers share a 36-second loop, wind loops every 18 seconds, and missing files fall back to silence.
