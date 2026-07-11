# GraphForge

Universal, plugin-based, **collaborative** graph-drawing & modeling app. One engine, many graph types (Flowchart → FSM → Network/Cloud → …), each added as a plugin without touching the core.

- **Frontend:** Next.js 15 (App Router) · SVG renderer behind a `Renderer` port · Yjs CRDT · dagre/ELK/d3-force behind a `LayoutEngine` port · Accessible Soft-UI (neumorphism) design system · RU/EN.
- **Backend:** NestJS (REST + WebSocket y-protocol collab) · PostgreSQL/Prisma · self-hosted JWT + guest link-tokens.
- **Architecture:** pnpm + Turborepo monorepo with a machine-enforced core→plugin boundary. See [`ARCHITECTURE.md`](./ARCHITECTURE.md) and [`docs/adr/`](./docs/adr).

## Prerequisites

- Node ≥ 22, pnpm 11, PostgreSQL 15+ (for the API).

## Getting started

```bash
pnpm install
cp .env.example .env          # fill secrets
pnpm dev                      # runs all apps/packages in watch mode
```

- Web: http://localhost:3000
- API: http://localhost:4000

## Common scripts

| Command | What |
|---|---|
| `pnpm build` | Build every package + app (Turbo) |
| `pnpm typecheck` | Strict TS typecheck across the repo |
| `pnpm lint` | ESLint |
| `pnpm test` | Vitest across packages |
| `pnpm boundaries` | Enforce architecture boundaries (dependency-cruiser) |
| `pnpm circular` | Detect circular deps (madge) |

## Layout

```
packages/  core · layout · renderer-svg · design-system · ui · api-contracts · config · plugins/*
apps/      web (Next.js) · api (NestJS)
```

Roadmap and phase gates: see the TZ referenced in `ARCHITECTURE.md`.
