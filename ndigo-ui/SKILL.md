---
name: ndigo-ui
description: Uses the Ndigo UI design system and copy-in registry. Use when adding UI components, tokens, or theming to an application.
compatibility: ">=0.0.1 <0.1.0"
---

# Ndigo UI: registry, components, tokens

## Decision table

| Goal                 | Command                                               |
| :------------------- | :---------------------------------------------------- |
| Initialize aliases   | `ndigo ui init [dir]`                                 |
| Find items           | `ndigo ui list`, `ndigo ui view <item>`               |
| Read markup contract | `ndigo ui view <item>` (installed copy, works offline) |
| Install items        | `ndigo ui add <item...> [--dryRun]`                   |
| Validate a source    | `ndigo ui validate [--registry <source>]`             |
| Machine-readable     | `ndigo ui list --json`, `ndigo ui view <item> --json` |

## The contract

- The registry is shadcn-compatible. `ndigo.ui.json` records the source and the
  install aliases; `ui.lock.json` records a SHA-256 per installed file.
- `ui add` installs each item's README beside its first file; `ndigo ui view
  <item>` reads it offline (attributes, events, methods, keyboard/ARIA notes).
- Installed source is copied into the application and belongs to it; there is
  no runtime component package.
- `theme` and `lib` are foundation items. Items declare their
  `registryDependencies`; `ui add` installs them first.
- `@ndigo/ui` ships a version-matched export index at
  `node_modules/@ndigo/ui/docs/llms.txt` when installed as a dependency.

## Registry source and aliases

`ndigo.ui.json` is written by `ui init` with the hosted registry
(`https://ndigo.dev/r/registry.json`) and default aliases (`src/ui`, `src/lib`,
`src/components`, `src/hooks`).

- **Set the aliases before adding.** Edit `ndigo.ui.json` when the client tree
  lives elsewhere (`web/ui`, `app/components`, …). The `theme` item targets
  `styles/` at the application root regardless of aliases.
- **A fetch failure means a bad source, not a bad item.** `ui add` exits 2 when
  a registry file 404s; pass `--registry <file|dir|URL>` to use another source.
  `@ndigo/ui` ships `registry.json` plus the item sources it references, so
  `--registry node_modules/@ndigo/ui/registry.json` is a complete offline
  source; the hosted registry serves the same tree at each declared path.
- **The `@/` alias is the consumer-side half of the contract.** Installed
  source imports `@/lib/base-element`; map `@/*` in **both** `tsconfig.json`
  (`paths`) and the bundler (esbuild `alias`, Vite `resolve.alias`).

## Items are elements *and* classes

Read `ndigo ui view <item>` before using it: `ui add` installs the item's
`README.md`, and `view` prints that markup contract (attributes, events,
methods, keyboard notes). Items installed before that behavior need one
re-run of `ui add` to capture it. Some items define custom elements
(`nd-card`, `nd-dialog`, behavior items built on `lib`); others are pure CSS
applied to native markup (`nd-button` → `class="nd-button"` on `<button>`,
likewise `nd-input`, `nd-field`, `nd-alert`, `nd-badge`). Never assume an
`<nd-*>` tag exists.

Element classes are added in `connectedCallback`, so server-rendered markup is
unstyled until the bundle runs: put the item's class in the server markup too
(`<nd-card class="nd-card">`) when the first paint matters.

## Browser client in a Node app

The registry is browser source. A Node app that serves pages needs a client
tree, a bundle, and a static route:

1. Install items into the client tree (`web/` here) with the aliases set.
2. Bundle one entry per page with esbuild or Vite; CSS imported from the entry
   is emitted beside the script.
3. Give the browser tree its own `tsconfig.json` (`lib: ["DOM"]`, the `@/*`
   path, a `declare module '*.css'` shim) and typecheck it in the same lane
   (`tsc -b server.json web/tsconfig.json`).
4. Serve the built output with `StaticController` (`/static/*`) or a
   `StaticFileView` route.
5. Add an oxlint override for the client tree (`env.browser`, with
   `@ndigo/no-browser-globals` off) or the lint lane fails on every `document`.
6. Check `.gitignore`: a bare `lib/` pattern silently ignores `web/lib/` (the
   registry foundation). Root-anchor it (`/lib/`).
7. Keep the platform's default CSP. External modules and stylesheets are
   covered by `script-src 'self'` / `style-src 'self'`; do not hash-pin inline
   blocks you can serve as assets.

## Sequence

1. `ndigo ui init` once per application, then set the aliases.
2. `ndigo ui add theme lib button input field dialog`
3. Import the token layer once, then use each item the way it is authored
   (`class="nd-button"`, `<nd-dialog>`, …).
4. `ndigo ui validate` after editing registry config.

## Traps

- **Install `theme` before styling anything.** Components consume the
  `--nd-*` token catalog; do not redeclare or hard-code those values.
- **Do not vendor a component by hand.** Add the registry item, then edit the
  installed file if needed; the lock file tracks it.
- **`ui add` writes files and installs npm dependencies.** Use `--dryRun` to
  plan, `--skipInstall` when dependencies are managed separately.
- **Behaviour elements snapshot their markup on connect.** `<nd-select>` builds
  its option collection once; changing items later needs a reconnect or
  re-render. Read the item README before making an element's content dynamic.
- **`ui view` prefers the installed copy.** Pass `--registry` to inspect a
  registry item instead; an older install without a README asks you to re-run
  `ui add` to capture its markup contract.

## Verify

`ndigo ui validate` passes, the installed items render in the app, and
`ui.lock.json` is committed.

## Example prompt

> Use ndigo ui to add a dialog and a button to this app. Install `theme` and
> `lib` first, then the items; keep the first version to one screen using the
> installed elements. Check focus and keyboard behavior in the browser, then
> run `ndigo ui validate` and commit `ui.lock.json`.
