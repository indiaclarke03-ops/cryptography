# Cryptography, Explained

An interactive explainer of cryptography for people with no technical background. Every idea is shown first through an everyday analogy, a 3D scene you can rotate and step through, or a hands-on demo, before any technical term appears.

**Live site:** https://indiaclarke03-ops.github.io/cryptography/

## What's inside

Each chapter is its own page (the header links open them), with Previous / Next chapter links at the bottom.

1. **Why secrets need maths** (`index.html`): a message crossing a network while Eve listens; toggle encryption on and off.
2. **The building blocks** (`building-blocks.html`): Caesar wheel (with "Crack it"), a generic rotor machine, AES as a transforming cube, Diffie–Hellman paint mixing, the public-key padlock (plus an elliptic-curve view), a SHA-256 avalanche, a digital-signature wax seal, and a step-through of the browser padlock (TLS).
3. **Timeline** (`timeline.html`): 35 events as a scroll-driven 3D journey, with filters and a 2D list view.
4. **Which lock for which door?** (`which-lock.html`): scenario picker and comparison table.
5. **How it goes wrong** (`risks.html`): the weakest-link chain, ten real failures and a quiz.
6. **How the field reacted to new technology** (`history.html`): a four-step pattern across eight waves.
7. **The future** (`future.html`): quantum threat shelf, lattice "nearest point" puzzle, Merkle-tree signatures, hybrid deployment and crypto-agility.
8. **Glossary and primary sources** (`glossary.html`).

Live demos (AES-GCM encryption, SHA-256, ECDSA signatures) use the browser's **Web Crypto API**; no cryptography is hand-rolled for protecting data. The AES cube uses a small teaching model to get every intermediate byte, and on load the page checks its output against Web Crypto's AES and shows the result.

## Run it locally

No build step. From the project folder:

```sh
python3 -m http.server 8000
```

Then open http://localhost:8000. Use `localhost` (not a LAN IP address): the Web Crypto demos only work on secure origins, which include `localhost` and `https://`.

## How it's built

- Plain HTML, CSS and JavaScript ES modules.
- [three.js](https://threejs.org/) 0.170.0 from jsDelivr through an import map (`OrbitControls`, `CSS2DRenderer`, `RoomEnvironment`, and `EffectComposer` with `UnrealBloomPass` for the glow).
- Scenes fill the screen. Captions and controls float in a panel at the bottom, and the camera frames the scene in the open space above it. Each scene has step dots, a full-screen button and keyboard controls (Space to play or pause, arrow keys to step).
- `js/lib/stage.js`: shared renderer, camera, lights, drag-to-rotate and labels. `js/lib/player.js`: shared Play / Back / Next / scrub / caption controls.
- `js/scenes/*.js`: one file per 3D scene. Each exports `options`, and `build()` returns its steps plus a deterministic `apply(step, progress)` function, which is what makes scrubbing and stepping backwards work.
- `js/fallbacks.js`: static SVG versions of every scene, with the same captions.
- `data/timeline.json`, `data/scenarios.json`, `data/glossary.json`: the content.

**Performance and accessibility:** scenes load just before they scroll into view, pause when off-screen, cap the pixel ratio (1.5 with bloom), turn bloom off on phones, and use instanced meshes for repeated objects. At most 7 scenes keep a live WebGL context at once (4 on phones); older ones are released and rebuilt on return. If WebGL is unavailable, or the reader has `prefers-reduced-motion` set, every scene shows its static version (reduced-motion readers can opt back in to 3D). All controls are native buttons and inputs, glossary terms are keyboard-focusable, and the layout works from 375px wide.

## Deployment

GitHub Pages serves the `main` branch from the repository root. `.nojekyll` stops Jekyll from processing the files, and every asset path is relative, so the site works under `/cryptography/`.

## Accuracy notes

Each timeline event has a `verify` field recording how its date was checked. Dates that can't be pinned exactly (~1900 BC, ~400 BC, ~850 AD) are marked `TODO` there and shown with "~" on the page. The 2030 and 2035 markers come from the final NIST IR 8547 (October 2026).
