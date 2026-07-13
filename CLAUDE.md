# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

**GraphForge** — a universal, plugin-based, collaborative graph-drawing app. One framework-agnostic engine, many graph types (Flowchart → FSM → Network/Cloud → …), each added as a **plugin package** without editing the core. pnpm + Turborepo monorepo; Next.js 15 frontend on Vercel, NestJS backend on a VM.

Two companion documents are authoritative and must be kept in sync when structure changes:
- **`ARCHITECTURE.md`** — the structural ledger (how the code is organized). Read it before any structural change; write back to it after.
- **`docs/adr/`** — the *why* behind decisions.

## Commands

Everything is orchestrated by Turborepo from the repo root. Node ≥ 22, pnpm 11 required.

| Command | What |
|---|---|
| `pnpm install` | Install workspace deps |
| `pnpm dev` | Run all apps/packages in watch mode (web :3000, api :4000) |
| `pnpm build` | Build every package + app (topological, `^build` first) |
| `pnpm typecheck` | Strict `tsc --noEmit` across the repo |
| `pnpm lint` | ESLint |
| `pnpm test` | Vitest across all packages |
| `pnpm boundaries` | **Enforce architecture boundaries** (dependency-cruiser) — must be 0 violations |
| `pnpm circular` | Detect circular deps (madge) |
| `pnpm format` / `pnpm format:check` | Prettier |

**Scope to one package** with pnpm filters:
```bash
pnpm --filter @graphforge/core test           # test just core
pnpm --filter @graphforge/core build          # build just core (deps must be built first)
pnpm --filter @graphforge/web dev             # run only the web app
```

**Run a single test file / test name** (Vitest has no repo config — plain defaults, tests colocated in `__tests__/` and `*.test.ts`):
```bash
pnpm --filter @graphforge/core exec vitest run src/__tests__/registry.test.ts
pnpm --filter @graphforge/core exec vitest run -t "plugin registry"
```

**Backend / Prisma** (from `apps/api`, or `pnpm --filter @graphforge/api <script>`):
```bash
pnpm --filter @graphforge/api prisma:generate    # generate client (dev = SQLite schema)
pnpm --filter @graphforge/api prisma:push        # push schema to dev.db
pnpm --filter @graphforge/api prisma:push:prod   # uses schema.postgres.prisma
```

**Runtime verification** — the standout QA mechanism of this repo. These are real end-to-end checks, not unit tests. Start the app(s) first, then run against the live server:
```bash
node scripts/verify-api.mjs          # REST security: auth, IDOR, validation, error envelope (12 checks)
node scripts/verify-collab.mjs       # WS collab gateway: sync + scope + cross-project isolation (6 checks)
node scripts/verify-connected.mjs    # full flow: register → create → collaborate through the server
node scripts/verify-phase0.mjs       # Phase-0 two-tab canvas (browser, Playwright)
```

## The one architectural invariant (read before touching package structure)

**`@graphforge/core` is the acyclic sink.** Everything depends *inward* toward `core`. `core` imports nothing internal and **never imports a plugin**. Plugins are discovered by **data** via the `PluginRegistry`, never by import. This is the whole point: "add a graph type = write a plugin package + one registry line in `apps/web`," never "edit the core."

`apps/web` is the **only** composition root allowed to import plugins.

These edges are **CI-enforced** by `.dependency-cruiser.cjs` (`pnpm boundaries`) — a violation fails the build:
- `core` → any internal package (core is the sink)
- `core` / `layout` / `renderer-svg` / `api` → `plugins/*`
- `plugins/*` → `plugins/*` (plugins never import each other)
- `plugins/*` → `apps/*`
- `api` → `ui` / `renderer-svg` / `design-system` / `layout` (backend is graph-type-agnostic; the Yjs doc is an opaque blob to it)
- any circular dependency

## Package map & allowed imports

| Package | Responsibility | May import (internal) |
|---|---|---|
| `@graphforge/core` | Zod schema + graph model + Yjs binding + plugin **contracts** + `PluginRegistry` + ports (`Renderer`, `LayoutEngine` interfaces) + renderer-agnostic `Scene` primitives | **nothing internal** |
| `@graphforge/layout` | Implements `LayoutEngine` port (dagre → ELK → d3-force). Pure functions; honor `pinned`. | `core` |
| `@graphforge/renderer-svg` | Implements `Renderer` port: `Scene`→SVG, hit-testing, viewport pan/zoom. | `core` |
| `@graphforge/design-system` | 3-tier CSS-variable tokens, neumorphic recipes, Tailwind v4 theme. **Buildless**, no components. | nothing internal |
| `@graphforge/ui` | React primitives (`Button`, `Icon` registry), i18next runtime. | `design-system` |
| `@graphforge/api-contracts` | Shared REST/WS DTOs + Zod (error envelope, share-token claims, auth/project DTOs). | `core` |
| `@graphforge/plugin-*` | One graph type each. Node/edge defs, `toScene`, inspector, i18n. | `core`, `ui`, `design-system` |
| `@graphforge/config` | Shared tsconfig + eslint presets. Buildless. | nothing |
| `apps/web` | Next.js 15. Dashboard + editor. **Composition root** for plugins. Internally **feature-first** (`src/features/*`). | everything |
| `apps/api` | NestJS. REST + WS collab + auth + Yjs persistence. | `core`, `api-contracts` |

## Critical seams (frozen early — review these before adding dependents)

- `packages/core/src/plugin/types.ts` — the plugin contract
- `packages/core/src/plugin/registry.ts` — data-driven discovery (the firewall)
- `packages/core/src/ports/{renderer,layout}.ts` — the swap points
- `packages/core/src/yjs/*` — CRDT binding
- `packages/core/src/layout-binding.ts` — tagged-transaction echo-loop fix (guards against a layout↔Yjs feedback loop)
- `apps/api/src/collab/collab.gateway.ts` — WS auth (JWT + guest tokens) + persistence

## State layers (web) — do not conflate

- **Yjs doc = collaborative truth.** Never mirror the Yjs doc into React state.
- **TanStack Query** = server state.
- **Zustand** = local UI state.
- **react-hook-form + Zod** = forms.

## Conventions

- **Package names:** `@graphforge/<name>`; plugins `@graphforge/plugin-<type>`.
- **Files:** PascalCase for React components (`Button.tsx`), kebab-case for non-component modules (`layout-binding.ts`) and folders.
- **Exports:** each package exposes a single public API via its `exports` map; shared libs build **dual ESM+CJS + d.ts** via `tsup` (NestJS/CJS and Next/ESM both consume cleanly). **No deep imports across package boundaries.**
- **No literals:** colors/fonts are CSS variables only; user-facing strings are i18n keys; icons come from the registry. Lint-enforced.
- TS is strict repo-wide with `noUncheckedIndexedAccess`, `noUnusedLocals/Parameters`, `verbatimModuleSyntax` (see `tsconfig.base.json`).

## Database gotcha

Dev uses **SQLite** — `apps/api/prisma/schema.prisma` (`provider = "sqlite"`, `DATABASE_URL` defaults to `file:./dev.db`, zero setup). **Production uses PostgreSQL** via the separate `apps/api/prisma/schema.postgres.prisma`. Model shapes are identical (`Bytes`→`BYTEA` is automatic). When changing the schema, update **both** files. The `.env.example` `DATABASE_URL` shows the Postgres form; local dev overrides it to `file:./dev.db`.

## When adding a new graph type (the core workflow)

1. Create `packages/plugins/<type>/` following the `flowchart` plugin as the template.
2. Implement the plugin contract from `core/src/plugin/types.ts` (node/edge defs, `toScene`, inspector, i18n).
3. Register it with **one line** in the `apps/web` composition root — never touch `core`.
4. Run `pnpm boundaries` to confirm no forbidden edges, then `pnpm test` + `pnpm typecheck`.
