# Kite Lane (compass-stays)

A Compass Digital portfolio concept: a landing page for a fictional village family homestay. The host family tells the story in the first person while a tilt-shift 3D miniature of the village turns under the reader: the last bus stop, the gate, the guest room, the garden, the wood-fire kitchen, the paddy walk and the night sky. Each pin opens into its photograph.

Live: https://compass-stays.vercel.app/

## Files

- `index.html`, `style.css`, `script.js`: the page. No build step for the site itself.
- `src/scene.js`: the 3D village (three.js r187), bundled to `assets/js/scene.min.js`.
- `assets/fonts/`: self-hosted Caprasimo, Spline Sans and Caveat (SIL Open Font License).
- `tests/site.test.mjs`: checks run by `npm test` and by GitHub Actions on Node 20 and 22.

## Rebuild the 3D bundle

After editing `src/scene.js`:

```bash
npm i --no-save three@0.187.0 esbuild
npx esbuild src/scene.js --bundle --format=esm --minify --target=es2020 --outfile=assets/js/scene.min.js
```

## Run locally

```bash
npx serve .
```

## Notes

- `script.js` starts the 3D map in its last block, after every constant it uses.
- Without WebGL, the same story runs on a drawn SVG map with the pins in place. With reduced motion, the chapters are a plain stack.
- See `PROJECT-HANDOVER.md` before turning this into a real site.
