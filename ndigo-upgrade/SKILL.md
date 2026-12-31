---
name: ndigo-upgrade
description: Upgrades Ndigo packages and adapts an application to framework changes. Use when bumping @ndigo/* versions or migrating after a breaking change.
compatibility: ">=0.0.1 <0.1.0"
---

# Upgrading Ndigo

## Decision table

| Goal                       | Command                                       |
| :------------------------- | :-------------------------------------------- |
| Compare installed versions | `ndigo update [dir] --check`                  |
| Apply the pinned versions  | `ndigo update [dir]`                          |
| Refresh agent context      | `ndigo ai update [dir]`                       |
| See what changed           | `CHANGELOG.md`, `docs/migrations/`            |
| Re-verify                  | `ndigo lint && ndigo typecheck && ndigo test` |

## Sequence

1. `ndigo update --check` — reads the version manifest and lists the drift.
   Only a monorepo checkout has `ndigo-versions.json`; in a standalone app the
   command prints `version manifest not found` and exits 2 (see Traps).
2. Read the changelog and any matching migration guide before applying.
3. `ndigo update` — applies exact pins, then `pnpm install`.
4. Fix breaking changes in the application (decorators, config, scripts).
5. `ndigo ai update` — regenerates `AGENTS.md` rules and `.agents/skills/`.
6. Run the full verification lanes; regenerate registry files if `ndigo ui`
   items changed.

## Standalone apps (consumer mirror)

`@ndigo/*` is pre-1.0 and not on npm, so a separate app installs packed
tarballs through `pnpm.overrides`. Upgrade by refreshing the mirror (the
framework's `pnpm mirror:pack --out <dir>`), re-merging its `overrides.yaml`
into `pnpm-workspace.yaml`, and running `pnpm install`; then read the framework
`CHANGELOG.md` and `docs/migrations/` for the version range you crossed.

## Traps

- **A missing manifest is not "no drift".** Without `ndigo-versions.json`,
  `update --check` reports the missing manifest and exits 2; a standalone app
  upgrades through the mirror instead (see above), never by reading that as
  "up to date".
- **Renames are hard, with no aliases.** A framework rename (for example
  `NodeSessionInterceptor` → `NodeSessionRouteHandlerInterceptor`, or
  `sessionTtlMs` → `sessionTTLMs`) only surfaces through `ndigo typecheck` and
  the tests; run them before believing an upgrade landed.
- **`pnpm add @ndigo/<pkg>` bypasses the mirror.** It resolves against the
  public registry and 404s; declare the dependency in `package.json`, then
  `pnpm install`.
- **Pins are exact.** The version manifest is the source of truth; do not mix
  versions across `@ndigo/*` packages.
- **The agent context is versioned.** After a framework update, the old
  `AGENTS.md` block describes the old surface; regenerate it with
  `ndigo ai update --force` and confirm with `ndigo ai check`.
- **Generated content is replaced.** Registry files, `.agents/skills/`, and
  `ui.lock.json` are outputs; edit the source or the registry, then regenerate.

## Verify

`ndigo typecheck`, `ndigo lint`, and `ndigo test` are green on the new
packages; `ndigo ai check` reports no stale agent content; for a mirrored app,
the refreshed `pnpm-workspace.yaml` installs cleanly.

## Example prompt

> Upgrade this app to the latest `@ndigo/*` pins: run `ndigo update --check`,
> read the changelog and any migration guide, apply with `ndigo update`, fix
> the breakages, run `ndigo ai update`, and finish with the full verification
> lanes.
