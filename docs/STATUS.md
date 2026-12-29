# Status

Everything in the brief is built. Releases come from tags: `.github/workflows/release.yml` builds each file, attaches it with checksums, then downloads it from the release page and plays a level to gold on its own system. A release stays marked as a pre-release until all of that has passed.

## How it was checked
- Every level's ordinary and gold answers replay in `tests/`, also with each order a quarter of a second late.
- Two rounds of blind playtests by AI testers who had not seen the answers: gold on all 39 levels, then on the 20 reworked ones. The shortcuts they found are closed, and the main ones are kept as tests. The last fixes after the second round were replayed but not playtested again.
- A random search looks for cheaper golds (`tools/reports/solver.md`). Finding none is not proof.
- The real interface is played by `tests/e2e/ui.mjs` with mouse, keys, touch and an imitation controller.

## Not checked
- Real controllers, phones, screen readers, Firefox and Safari. Sound has been measured, not heard.
- Frame rate on a real graphics card. The closest figure is 52 to 57 frames a second with 60 bags out on GitHub's virtual Mac. The rules take about 0.03 ms a tick with 60 bags, and a crowded picture 74 to 80 draw calls.
- Nobody outside the project, and no child, has played it yet.

## Known limits
- Two tabs that edit home-made levels at once overwrite each other's list.
- Painting a level needs a mouse, touch or keys, not a controller.
- On a phone some levels start zoomed in. Pinch or drag to see the rest.
- 25 of 39 flights leave in under two minutes; the brief asked for two to three (decision 20).

## Who works where
`src/sim` rules, `src/render` picture, `src/app` and `src/ui` screens and input, `src/audio`, `src/story`, `src/editor`, `levels/`, `tests/`, `tools/`. `dev/` holds bench pages that are not shipped.
