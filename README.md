# Time Chamber

An offline practice space for Bharath. Make a decision, see its consequences, then rewind one move and test your reasoning against the same conditions.

[Desktop](screenshots/chambers.png) · [Mobile](screenshots/mobile.png) · [Comparing rescues](screenshots/rewind.png) · [Memory route](screenshots/memory.png) · [Signal search](screenshots/signal.png)

## Start

Serve the repository over HTTPS or localhost. From the repository root, run `python -m http.server 3000 --bind 127.0.0.1` and open <http://127.0.0.1:3000/>. On Windows, use `py` if needed. Opening the HTML as a file skips the server required by browser modules and service workers.

1. **The Last Crossing** gives you five seats, ten hikers and bridges that close. Drive by selecting a camp. Try a route, then use **Rewind** just before a costly decision. **New valley** varies deadlines, demand, capacity and roads. A route search sets a reachable deadline.
2. **Memory Palace** starts with unaided recall. Attach a fresh list to eight landmarks, rehearse the weak links and type the sequence from memory. Under **New run**, bring your own list or retest the last completed list without seeing it. Outside the app, ask a friend for eight objects and repeat them forwards and backwards.
3. **Signal Hunter** lets you preview how each scan divides the possible sites. Aim with taps, clicks or arrow keys. Lock once. In **Interference**, one reading can be wrong. Start a new run for a fresh target after a reveal.

**Timelines** holds saved runs and their paths. Rewinding copies a decision prefix and preserves the seed, map, word list or signal conditions. The comparison identifies the first different move and shows each path’s outcome. The local mentor uses route search, evidence partitions, recall errors and earlier attempts. It can give progressively stronger hints within these simulations. It has no external AI or knowledge of your life.

## Offline use and recovery

Wait for **Settings → Ready offline** on the first online visit. Use the browser’s install or Add to Home Screen command where supported. The service worker caches all runtime files and the example.

Decisions and recall drafts are saved in this browser’s localStorage. Use one tab at a time. **Settings → Export backup** downloads version 1 JSON with imported chambers, custom words and histories. Keep the file private. Export regularly and before clearing site data or changing devices. There is no account or sync.

**Restore backup** validates every path by replaying it before confirming replacement. **Recover before last restore** swaps back to the pre-restore copy. On unreadable local data, the app tries the previous save and then the recovery copy. These copies share browser storage and can be erased together. The file and active archive limit is 1.5 MB. If space runs low, export and delete older runs in **Timelines**.

## Author a chamber

1. Download the [Night Market example](examples/night-market.json) from **Import chamber**. Choose the file and confirm to play it as supplied.
2. To create a variation, copy the file, set `id` to `pack-rain-market`, change `title` and update the brief. For example, raise the meal target from 45 to 50. This removes one of the two winning routes.
3. Keep `format` as `chamber` and `version` as `1`. Use a unique `pack-` id with lowercase letters, digits and hyphens. Include `description`, `brief` and `transfer` as plain text.
4. Define 1–5 named resources with integer `initial` and minimum `goal` values from 0 to 999. Write 2–8 stages. Each has a `prompt`, a mentor `hint` and 2–3 choices. Each choice has a `label`, a `result` and a `delta` array in resource order. For example, `[12,-2,8]` earns 12 credits, spends two hours and serves eight meals.
5. Import the new file. Going below zero ends the attempt. At the last stage every minimum must be met. The validator rejects unknown fields, malformed data, and scenarios without both winning and losing paths. It renders text literally and supports no code, expressions or remote assets.

This format supports resource decisions. A new kind of interactive board needs a JavaScript engine like those in [src](src/), plus a renderer and tests. Keep version 1 replay semantics stable or migrate old histories before changing a rule, word order or seed sequence.

## Test and deploy

There is no build or runtime dependency. For the full test suite use Node 22+, Python 3.10+, Playwright for Python and Chromium. Install test tools with `python -m pip install playwright` and `python -m playwright install chromium`, or set `CHROMIUM` to an installed browser executable.

- `npm test` runs all Node and headless browser checks.
- `node --test tests/engine.test.js` checks simulations, replay and data integrity alone.
- `python tests/browser.py --screenshots` runs the browser flows and refreshes the captures. It serves only the project under `/time-chamber/` on a temporary loopback port.

For GitHub Pages, publish the repository root as static files at `/time-chamber/`. The relative manifest, service worker, scripts and artwork also work at the root of a local server. Update the cache name in `sw.js` whenever runtime assets change, and include new files in its shell list. Close older tabs to let an updated worker take over.
