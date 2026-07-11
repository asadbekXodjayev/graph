# ADR-0001 — Modular monorepo with an enforced core→plugin boundary

- **Status:** Accepted
- **Date:** 2026-07-11
- **Context TZ:** `C:\Users\hp\.claude\plans\sorted-jumping-harp.md`

## Context

GraphForge must eventually support ~18 graph types across 5 categories, be collaborative (Yjs), and run as two deployables (Next.js on Vercel + NestJS on a GCP VM). The primary long-term risk is that graph-type-specific code leaks into the engine, turning "add a type" into "edit everything" — spaghetti. A secondary risk is ESM/CJS interop pain between a React frontend and a NestJS (CJS-leaning) backend that share domain code.

## Decision

1. **pnpm workspaces + Turborepo monorepo (Rung 4).** Framework-agnostic domain logic lives in publishable-shaped internal packages consumed by both apps.
2. **`@graphforge/core` is the acyclic sink.** It defines the document schema, graph model, Yjs binding, the `GraphTypePlugin` contract, the `PluginRegistry`, and the `Renderer`/`LayoutEngine` **ports** — and imports nothing internal. Plugins are discovered via the registry (data), never imported by core.
3. **Machine-enforced boundaries.** `dependency-cruiser` forbids the illegal edges (core→plugin, plugin→plugin, api→ui, etc.); `madge --circular` forbids cycles. Both run in CI; violations fail the build. An architecture without enforcement is a suggestion.
4. **Dual ESM+CJS builds (`tsup`) for shared libs.** Sidesteps ESM/CJS interop: Next imports ESM, NestJS requires CJS, both from one build.
5. **The backend is graph-type-agnostic.** `apps/api` imports only `core` + `api-contracts` and treats each project's Yjs document as an opaque CRDT blob. Adding a plugin therefore requires **zero** backend change.

## Consequences

- **Positive:** adding a graph type is a new `packages/plugins/<x>` package + one line at the composition root; the engine, renderer, layout, and backend stay untouched. Boundaries can't rot silently — CI catches them. No ESM/CJS runtime surprises.
- **Negative:** more upfront setup (8 packages, dual builds, boundary config) than a single app; a build step in the dev loop (mitigated by `turbo watch`).
- **Rejected alternative:** single Next.js app with the backend as route handlers — cannot host a stateful WebSocket collab server well, and offers no enforced core/plugin isolation.
