# NeuraDraw backend review

Reviewed the backend source, manifests and lockfile, Docker and Compose configuration, CI, authentication flow, and the React canvas and socket code. The comparison starts at commit `f1df8fe`. Tests used isolated accounts and a temporary local MongoDB 7 instance.

**The main recognition failure was lost stroke information during resizing.** The image pipeline and compatible dependency updates are applied. Before deploying publicly, address session handling and the default signing secret.

## What reached the model

The old browser created a 224×224 JPEG, waited for it, discarded it, then sent a full-board JPEG as a data URL. The server cropped the board and left the final reduction to the model processor. At that scale, the sampled pixels could completely miss thin lines. A visible test square produced 784 zeroes. The normal browser JPEG already had a white background. Direct transparent PNG input had an additional problem because the grayscale conversion ignored alpha.

Here is the actual model input from `Backend/debug.png`, with empty outer rows trimmed for readability. The left side used the old browser JPEG export. Each character on the right represents one grayscale pixel of the new input.

```text
Before                            After
|                            |   |         .+##.              |
|                            |   |      .+######+.            |
|                            |   |     +####+.+###+.          |
|              #             |   |   .####.    .+###++        |
|       #                    |   |  .###+        .+####+.     |
|                            |   | .###+..         .+#####.   |
|                     .      |   | +#########++++++#######+   |
|        +#         #        |   | +#...++############+..#+   |
|                            |   | +#.                  .#+   |
|                            |   | +#.     ........      #+   |
|                            |   | .#+     .######+      ##   |
|           #           +    |   | .#+     .##..+#+      ##   |
|                       #    |   |  #+      ##  .#+      ##   |
|                       #    |   |  #+      ##  +#.      ##.  |
|                            |   |  #+      ##  +#.      +#+  |
|                            |   |  #+......##..+#...... +#+  |
|     #               ####   |   |  ########################+ |
|                            |   |  ##++........+++.++++++##+ |
```

The first guess changed from *rain* to *barn*. *House* ranked second. The model can still confuse similar objects. It sees the whole board as one drawing and has a fixed vocabulary of 345 labels. For example, it has no *heart* label. Clear the board between unrelated objects.

## Changes applied

- [Browser export](Frontend/src/snapshot.js) and [stroke completion](Frontend/src/DrawingApp.jsx) now send a single asynchronous binary PNG. Only the upload copy is reduced when necessary. A new stroke, clear, or disconnect invalidates a pending export.
- [Snapshot handling](Backend/src/sockets/snapshot.js) checks byte count, image framing, metadata and pixel limits. The full-color board is retained for late joiners. Older clients can send PNG and JPEG data URLs within those limits. Roll out the server first.
- [Recognition](Backend/src/ai/sketch.js) composites onto white, detects bright and dark colors, crops to visible ink, preserves proportions and centers the result. It projects strokes onto a finer grid and averages coverage into the [model's 28×28 single-channel input](https://huggingface.co/Xenova/quickdraw-mobilevit-small/blob/main/preprocessor_config.json). Thin lines get additional width. Empty boards skip inference.
- [Room events](Backend/src/sockets/drawingSocket.js) validate brush settings and points. One segment is enough to update a board. Each room runs one prediction at a time and keeps only the latest waiting sketch. Clearing, disabling AI or closing the room invalidates stale predictions. Model errors now show an error instead of a fabricated 100% “User Doodle” result.
- The loader uses the image model and processor directly. This eliminated a tokenizer metadata lookup that failed offline even with cached weights. The backend honors `HF_HOME`, including the Docker cache volume. The browser no longer fetches an unused ML library.
- The [backend lockfile](Backend/package-lock.json) now resolves compatible updates including MongoDB driver 7.9.1, Mongoose 9.13.6, Engine.IO 6.6.13 and `ws` 8.23.4. The production npm audit went from 10 findings (3 critical, 5 high, 2 moderate) to **zero**. The full audit still reports two moderate development-only entries through `nodemon → minimatch`. npm's proposed forced downgrade was left out. Track a compatible release or test the Node watch mode separately. See [the first minimatch advisory](https://github.com/advisories/GHSA-g3hv-75wg-m249) and [the second advisory](https://github.com/advisories/GHSA-c859-jr93-m5j4).

## Remaining work in priority order

### Before public deployment

1. **Fix refresh-token rotation and logout.** [The controller](Backend/src/controllers/auth.controller.js#L31) compares complete JWT strings using bcrypt and scans every unrevoked session. [bcrypt consumes at most 72 bytes](https://github.com/dcodeIO/bcrypt.js#security-considerations). Tokens for the same user can share that prefix, so comparisons can select the wrong session. Use a unique high-entropy refresh credential per session, store a digest of the entire credential and rotate it with one conditional database update. Test two devices, concurrent refreshes and independent logouts. Add an expiration date and [TTL index](https://www.mongodb.com/docs/manual/core/index-ttl/) to [sessions](Backend/src/models/session.model.js), and check expiry in the request path.
2. **Separate access and refresh credentials.** [getUser](Backend/src/controllers/auth.controller.js#L153) and the [socket handshake](Backend/src/sockets/drawingSocket.js#L141) verify a signature without enforcing an access-only token purpose or active session. Open sockets have no expiry check. Enforce [distinct JWT validation rules](https://www.rfc-editor.org/rfc/rfc8725.html#section-3.12), bind access to a live session, and [disconnect or reauthenticate sockets](https://cheatsheetseries.owasp.org/cheatsheets/WebSocket_Security_Cheat_Sheet.html#session-management) on expiration or logout.
3. **Require a deployment secret.** [Root Compose](compose.yaml#L23) falls back to a published signing key. The server checks only that some value exists. Supply an independent production secret, make Compose fail when it is missing, and rotate any deployments that used the fallback. The generated local secret belongs only to this checkout.
4. **Control request volume.** [Auth routes](Backend/src/routes/auth.routes.js) have no application throttling. [Login](Backend/src/controllers/auth.controller.js#L108) distinguishes an unknown user from a wrong password. Return a consistent failure and [rate-limit authentication](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html#login-throttling). Add per-user limits on room creation, drawing traffic and snapshots plus a server-wide inference limit. The current queue limits work within each room only.
5. **Tighten deployment boundaries.** [Production CORS](Backend/src/config/cors.js#L10) still includes development origins. [Socket.IO CORS](https://socket.io/docs/v4/handling-cors/) covers polling only. Apply the deployment origin list to WebSocket handshakes too. Match [proxy trust](Backend/src/app.js#L12) to the [actual proxy topology](https://expressjs.com/en/guide/behind-proxies/), enforce HTTPS for production cookies and check the origin on cookie-based refresh and logout requests.

### Reliability and collaboration

- **Keep boards consistent across devices.** [Live strokes](Frontend/src/DrawingApp.jsx) use local CSS pixels while restored snapshots stretch to the receiving viewport. Spray particles use independent randomness. Concurrent artists can submit different copies of a board. Use a common canvas coordinate system, deterministic spray seeds and ordered room revisions before relying on multi-device recognition.
- **Plan for restarts and multiple servers.** The [room map](Backend/src/sockets/drawingSocket.js#L6) lives in one process. Restarting loses active boards. Multiple replicas need shared room state, a compatible Socket.IO adapter and a snapshot or stroke store. The lobby currently broadcasts the full room list to every connected user.
- **Distinguish outages from invalid credentials.** [getUser and logout](Backend/src/controllers/auth.controller.js#L153) catch database errors alongside token failures. Log storage failures without request bodies or secrets, and return a retryable server error when revocation cannot be confirmed. Add automated MongoDB tests for refresh, logout and connection loss.
- **Check AI separately from database readiness.** [Health](Backend/src/app.js#L35) checks MongoDB. A healthy API can still lack working model files. Run the real-model smoke test during deployment, capture inference latency and errors, and keep drawing usable when AI is down.
- **Align configuration.** The backend-only [Compose file](Backend/compose.yaml) starts no database. A loopback URI inside that container targets the container itself. Use [root Compose](README.md#running-full-stack-with-docker-compose) for the included MongoDB service. The backend manifest advertises Node 20+, while the locked Mongoose version needs at least 20.19. Align the runtime, CI and engine declaration on a supported release.

## Verification and limits

| Check | Result |
| --- | --- |
| Local image and Socket.IO suite | 12 passed, including rapid strokes, invalid uploads, host controls, clearing and failed inference |
| Live QuickDraw model | 3 passed with a fresh cache and again offline, covering a square, thin yellow triangle and thick pale circle |
| Frontend | 3 snapshot tests, ESLint and production build passed |
| Two Chromium clients and temporary MongoDB 7 | Registration, login, profile, refresh, late join, AI toggle, shared predictions, clear, close and logout passed. Four deliberately delayed PNG exports could not undo a remote clear. |
| Configuration | Both local environment files loaded. Compose resolved them without exposing the signing secret to the frontend. The container images were not built. |

The same model and weights were used for both paths. In a separate comparison, Chromium replayed **400 freehand drawings** from [Google's Quick, Draw! dataset](https://github.com/googlecreativelab/quickdraw-dataset#simplified-drawing-files-ndjson) with a 6-pixel black brush. The old path matched **0/400** first guesses. The new path matched **318/400 (79.5%)**. These are results for this replay. The model was trained on Quick, Draw! data and may have seen some samples. Accuracy on users' own drawings will vary.

For this comparison, the first ten rows of each category were reserved for development. Rows 11–30 were replayed without filtering on prior recognition. Each stroke used separate canvas line segments at 1.2× scale on a 780×440 canvas. The old export used JPEG quality 0.85 on white. The new export used transparent PNG. The categories were airplane, apple, banana, bicycle, butterfly, car, cat, chair, clock, cup, dog, envelope, flower, house, sailboat, shoe, square, sun, tree and umbrella.

Run the following from the repository root to repeat the checked-in tests. The model check downloads its files if the cache is empty. The freehand dataset comparison was a separate local experiment.

```sh
npm --prefix Backend test
npm --prefix Backend run test:ai
npm --prefix Backend audit --omit=dev
npm --prefix Frontend test
npm --prefix Frontend run lint
npm --prefix Frontend run build
```
