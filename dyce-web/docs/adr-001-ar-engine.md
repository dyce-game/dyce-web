# ADR-001: AR Engine Abstraction Layer

**Status:** Accepted (Phase 1 — decision gate pending Phase 1 placement test)

## Context

Dyce AR needs to work on both Android (Chrome 90+) and iOS (Safari) without requiring a native app install. These platforms have fundamentally different AR capabilities:

- **Android Chrome 90+**: Supports `WebXR Device API` with `immersive-ar` and `hit-test` features natively.
- **iOS Safari**: Does not support WebXR AR mode; requires a third-party tracker library loaded as a WASM bundle.

We also need a **fallback mode** for desktop and unsupported devices (QR preview, testing) that renders the 3D scene in a standard orbit view without camera passthrough.

## Decision

We abstract all AR runtime details behind a single `ARSession` interface (`src/ar/index.ts`):

```
ARSession
  ├── onSurfaceFound: (pose: Matrix4) => void   // called each frame with the latest surface hit
  ├── onFrame: (deltaMs: number) => void        // called on each animation frame
  ├── onEnd: () => void                         // called when the session ends
  ├── start(): Promise<void>
  └── stop(): void
```

Three implementations:

| Mode | File | When used |
|------|------|-----------|
| `webxr` | `src/ar/webxr.ts` | Android Chrome 90+: `navigator.xr?.isSessionSupported('immersive-ar')` returns true |
| `tracker` | `src/ar/tracker.ts` | iOS Safari: WebXR unavailable; `NEXT_PUBLIC_AR_TRACKER` selects library |
| `fallback` | `src/ar/fallback.ts` | Desktop, unsupported browsers, CI |

`detectARMode()` runs the checks in order and returns the first matching mode.

## iOS Tracker Library Decision Gate

Two candidates were evaluated in Phase 1:

| Library | Bundle size | License | Surface tracking |
|---------|------------|---------|-----------------|
| 8thWall OSS fork | ~2 MB | Apache-2.0 (OSS fork) | World tracking via SLAM |
| Zappar for Three.js | ~3 MB | Apache-2.0 | InstantWorldTracker |

**Decision pending.** The Phase 1 placement test (`/play/test`) will run on real iOS devices at the target venue tables. Whichever library produces reliable surface tracking in that environment becomes the production choice. Set `NEXT_PUBLIC_AR_TRACKER` to `'8thwall'` or `'zappar'` after the test.

## Consequences

- All game layers (`ARCanvas`, Cup Pong, Block Game, Whot) depend only on `ARSession` — they never check the platform.
- Swapping or adding a tracker library requires only a new `ARSession` implementation, not changes to any game.
- The placement test page (`/play/test`) serves as the decision-gate for Phase 1 sign-off.
