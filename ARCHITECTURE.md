# ARCHITECTURE.md — GraphForge (the ledger)

> Single source of truth for **how the code is structured**. Every structural change reads this first and writes back after. Companion: `docs/adr/` for the _why_ behind decisions. TZ: `C:\Users\hp\.claude\plans\sorted-jumping-harp.md`.

## Structure rung

**Rung 4 — modular monorepo (pnpm + Turborepo).** Justified (not over-architecture) by: two runtimes (Next.js on Vercel + NestJS on a VM), a framework-agnostic domain model shared by both, 18+ future graph-type plugins that must be added behind an **enforced** boundary, and a multi-year lifespan. Inside `apps/web` the internal structure is **feature-first** (a lighter rung nested within).

Climb trigger: none anticipated above Rung 4. If a second frontend or a public SDK appears, revisit.

## The one invariant

**`@graphforge/core` is the acyclic sink.** Everything depends _inward_ toward `core`. `core` imports nothing internal and, above all, **never imports a plugin**. Plugins are discovered by **data** (the `PluginRegistry`), never by import. This is what makes "add a graph type = write a plugin package + one registry line," never "edit the core."

## Packages & allowed imports

| Package | Responsibility | May import (internal) |
|---|---|---|
| `@graphforge/core` | Zod schema + graph model + Yjs binding + plugin **contracts** + `PluginRegistry` + ports (`Renderer`, `LayoutEngine` interfaces) + renderer-agnostic `Scene` primitives | **nothing internal** |
| `@graphforge/layout` | Implements `LayoutEngine` port: dagre (P1), ELK (P2), d3-force (P3). Pure functions, honor `pinned`. | `core` |
| `@graphforge/renderer-svg` | Implements `Renderer` port: `Scene`→SVG, hit-testing, viewport pan/zoom. | `core` |
| `@graphforge/design-system` | 3-tier CSS-variable tokens, neumorphic recipes, Tailwind v4 theme. No components. | nothing internal |
| `@graphforge/ui` | React primitives (`Button` 5-state + Framer Motion), `Icon` registry, i18next runtime. | `design-system` |
| `@graphforge/api-contracts` | Shared REST/WS DTOs + Zod: error envelope, share-token claims, auth/project DTOs. | `core` |
| `@graphforge/plugin-*` | One graph type each (flowchart, fsm, …). Node/edge defs, `toScene`, inspector, i18n. | `core`, `ui`, `design-system` |
| `@graphforge/config` | Shared tsconfig + eslint presets. Buildless. | nothing |
| `apps/web` | Next.js 15. Dashboard + editor. **Composition root** for plugins. | everything |
| `apps/api` | NestJS. REST + WS collab + auth + Yjs persistence. | `core`, `api-contracts` |

## Forbidden edges (CI-enforced via `.dependency-cruiser.cjs`)

- `core` → any internal package (core is the sink)
- `core` / `layout` / `renderer-svg` / `api` → `plugins/*` (only `apps/web` may import plugins)
- `plugins/*` → `plugins/*` (plugins never import each other)
- `plugins/*` → `apps/*`
- `api` → `ui` / `renderer-svg` / `design-system` (backend is graph-type-agnostic; treats the Yjs doc as an opaque blob)
- any circular dependency (`madge --circular`)

## Conventions

- **Package names:** `@graphforge/<name>`; plugins `@graphforge/plugin-<type>`.
- **Files:** PascalCase for React components (`Button.tsx`), kebab-case for non-component modules (`layout-binding.ts`), folders kebab-case.
- **Exports:** every package exposes a single public API via its `exports` map (dist for built libs). No deep imports across package boundaries.
- **Builds:** shared libs build **dual ESM+CJS + d.ts** via `tsup` (so NestJS/CJS and Next/ESM both consume cleanly). Typecheck via `tsc --noEmit`.
- **State layers (web):** Yjs doc = collaborative truth (never mirrored into React state); TanStack Query = server state; Zustand = local UI state; react-hook-form + Zod = forms.
- **No literals:** colors/fonts are CSS variables only; user-facing strings are i18n keys; icons come from the registry. Enforced by lint.

## Critical seams (freeze early — reviewed before dependents pile on)

- `packages/core/src/plugin/types.ts` — the plugin contract
- `packages/core/src/plugin/registry.ts` — data-driven discovery (the firewall)
- `packages/core/src/ports/{renderer,layout}.ts` — the swap points
- `packages/core/src/yjs/*` — CRDT binding
- `packages/core/src/layout-binding.ts` — tagged-transaction echo-loop fix (Risk #1)
- `apps/api/src/collab/collab.gateway.ts` — WS auth (JWT + guest) + persistence

## Build status (2026-07-11)

**Implemented + verified** (Phase 0 + Phase 1 vertical slice):
- All 8 packages + both apps build green (`turbo build` 8/8); 29 unit tests pass; 0 boundary violations; 0 circular deps.
- **Frontend:** landing, register/login, dashboard (category sidebar + project grid), demo canvas (BroadcastChannel), real project editor (backend WS). Neumorphic tokens, SVG renderer, dagre layout, Yjs collaboration.
- **Backend:** JWT auth (argon2) + guest share-tokens, projects CRUD (IDOR-guarded), share links, collaboration WS gateway (view/edit scope), Yjs persistence, security (helmet + strict CORS + throttler + error-envelope filter).
- **Runtime-verified** via `scripts/verify-*.mjs`: Phase-0 two-tab canvas (browser), REST security 12/12 (auth + IDOR + validation + envelope), collab gateway 6/6 (sync + scope enforcement + cross-project isolation), full connected flow (register → create → collaborate through the server).
- Runtime verification caught + fixed a real concurrency bug: a hydrate race in `DocRoomService.acquire` that put concurrent joiners in separate rooms (fixed with an in-flight-promise guard).

## Known flags / follow-ups

- **DB:** dev uses **SQLite** (`apps/api/prisma/schema.prisma`, zero-setup, verifiable locally). **Production switches `provider` to `postgresql`** — model shapes identical, `Bytes`→`BYTEA` automatic.
- **Auth hardening (planned):** refresh token should move to an httpOnly cookie (currently JSON + localStorage in the client baseline). Google OAuth endpoint is stubbed pending credentials.
- **Not yet built (Phase 1 remainder):** `@graphforge/ui` package (5-state `<Button>` + `<Icon>` registry) — pages currently use CSS-module buttons consistent with the tokens; export (PNG/SVG/PDF); in-editor Share UI; RU/EN i18next runtime toggle.
- Tailwind v4 (CSS-first `@theme`) chosen to align with CSS-variable tokens — ADR-0002 to be written when the ui package lands.
- Single-VM WS for MVP; horizontal scale-out (sticky sessions + y-redis) documented as Phase 3+.
