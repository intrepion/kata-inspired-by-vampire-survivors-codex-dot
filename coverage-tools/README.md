# Authored Nightfall coverage

From the repository root with Node.js 24:

```sh
npm ci --prefix coverage-tools --ignore-scripts
npm run --prefix coverage-tools report
```

The report covers the whole authored game runtime: `src/game.ts`, `src/main.ts`, and `src/scene.ts`. Unexecuted authored lines and branches remain in the denominator. Tests, build tools, styles, and dependencies are not included in the runtime metric. The report instruments the TypeScript before translation and validates collected source maps before combining results. It does not enforce a percentage threshold.

The runner executes the shipped game tests and additional engine regressions, exercises the actual entry module with DOM, storage, input, and scene fixtures, and checks the actual scene's CPU-side geometry and instance state with Three.js. Only the WebGL output boundary is stubbed in the scene test. The report does not replace the existing browser tests and is not a visual or GPU correctness check.

Set `NIGHTFALL_COVERAGE_JSON` to a file path to save raw per-location counts for inspecting gaps.
The localhost browser suite does not save images by default; set
`NIGHTFALL_MOBILE_SCREENSHOT` to an explicit output path if needed. Set
`NIGHTFALL_SANDBOXED_CHROMIUM=1` to run it with Chromium's sandbox enabled
and allow software WebGL on test machines.
