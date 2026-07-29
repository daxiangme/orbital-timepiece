# Prototype Instructions

Run the local server yourself and open the preview in the browser available to this environment. Do not give the user server-start instructions when you can run it.

Before making substantial visual changes, use the Product Design plugin's `get-context` skill when the visual source is unclear or no longer matches the current goal. When the user gives durable prototype-specific design feedback, preferences, or decisions, record them in `AGENTS.md`.

When implementing from a selected generated mock, treat that image as the source of truth for layout, component anatomy, density, spacing, color, typography, visible content, and hierarchy.

Build app UI in `src/`. Keep `.openai/hosting.json`, `worker/index.js`, `scripts/prepare-sites-build.mjs`, and `tests/sites-worker.test.mjs` intact so the same local prototype can be handed to Sites. Before a Sites handoff, run `pnpm run build` and `pnpm run test:sites`; the build must leave `dist/client/index.html`, `dist/server/index.js`, and `dist/.openai/hosting.json`.

## Durable design decisions

- The selected visual source of truth is `reference/orbital-clock.png` (the second generated direction, “Orbital Clock”).
- Private brand artwork lives only in the ignored `.private/branding/` workspace. Never alter its geometry, silhouette, proportions, terminal chevron/underscore, overlaps, or negative spaces. Color-only variants are allowed; its background must remain a visibly distinct near-black rounded-square card matching the source logo's generous corner proportion, with fully transparent pixels outside the rounded card.
- Keep the homepage as a single-screen personal timepiece. Do not add projects, biography, marketing, pricing, or business content.
- Show the live `Asia/Shanghai` time with working 12H/24H and accent-palette controls.
- Preserve the black orbital composition, mint/cyan glow, asymmetrical oversized clock, and sparse technical labels.
- Keep ICP output disabled and absent until approval; never display a placeholder or invent a filing number. After approval, configure the exact issued ICP filing number (including any site suffix such as `-1`) through the documented environment variables.
- Use Three.js for the orbital gravity field so its bright convergence point and warped lattice smoothly follow the pointer; never leave a second fixed focal point in the background.
- Keep the distant lattice and outer trajectory field anchored to canvas/world coordinates. Pointer movement must change the field's focus and deform/reorient the paths; never rigidly translate the entire field with the cursor.
- Any persistent gravitational guide rails must stay extremely faint and converge on the exact pointer core, not on a nearby apparent center. Independent meteor trails should record their own flight path and only bend toward the pointer after capture.
- Keep the full-screen guide field sparse: no more than approximately ten faint principal paths. Any denser secondary filaments must stay localized to the immediate focus region and disappear from the outer field.
- The prominent lines should read as transient meteor trails, not permanent orbit rails. Meteors cruise independently outside the pointer's capture radius; only a nearby meteor bends, accelerates into the live pointer core, disappears, and triggers a restrained absorption pulse.
- On fine-pointer desktop devices, hide the system cursor only after the custom luminous pointer is ready. Preserve the system cursor for reduced-motion, touch/coarse-pointer, forced-colors, and rendering-failure fallbacks.
- On cursor-aware controls, morph the luminous dot into a rounded flowing border that follows the element's live bounds; restore the dot when the pointer leaves. Meteor absorptions should accumulate into a capped, smoothly growing dot and halo rather than resetting after each pulse.
- Keep the free-space magnetic cursor compact and restrained: use a small white landmark, a tight low-opacity mint/cyan halo, localized lattice deformation, and faint attraction rings even at maximum stored mass. Do not let the convergence effect dominate a large portion of the viewport.
- Apply that border morph only to the real target: each 12H/24H button and each visible palette dot, never the surrounding control group or palette container.
- When the pointer crosses the live clock, apply the moving specular highlight only to the individual digit under the pointer. Separators do not receive the highlight or a cursor border.
- Do not maintain a fixed visible meteor count or respawn individual meteors immediately. Spawn a small random batch every five visible-page seconds and let exited or absorbed meteors remain dormant until a later batch.
- Pointer movement keeps the original near-field absorption active: nearby meteors bend into the live cursor core automatically. A left click on non-control space triggers a one-shot full-screen capture of every currently visible meteor; right-clicking that space atomically releases every stored point as an outward burst, clears the stored mass, and suppresses the page context menu there.
- Keep meteor storage finite (desktop 24, mobile 12). At capacity, additional meteors must pass by instead of being consumed invisibly, so every stored point can be emitted one-for-one.
- Keep that field visually close to the selected artwork: a few independent glowing meteor heads with short fading tails over very faint gravitational guides. Do not turn the field into a dense pinwheel, spiral hatch, or wall of repeated dashes.
- Give the live clock readable 3D depth through layered extrusion, cursor-reactive perspective, and moving highlights while keeping it semantic DOM text.
- Keep the original `MagneticControl` interaction while respecting reduced-motion preferences. Do not reintroduce React Bits or add a generic outward left-click spark because it conflicts with the left-button absorption gesture.
- On every fine-pointer page entry or refresh, show a non-blocking three-step technical guide for near-field absorption, left-clicking to absorb all, and right-clicking to release. The first step completes only after an automatically attracted meteor has actually reached the pointer and entered storage; pointer movement by itself and full-screen click absorption never count. Advance the remaining steps only after their exact gestures are performed in sequence; do not auto-advance or auto-dismiss, and hide the guide only after the final right-click succeeds. Omit it for coarse pointers and reduced-motion users. Render this guide in Chinese when the system's primary language is Chinese; use English for every other language.
