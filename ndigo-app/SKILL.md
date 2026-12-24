---
name: ndigo-app
description: Scaffolds, runs, configures, and updates a Ndigo application. Use when creating an app, adding scripts, changing configuration, or running the dev loop.
compatibility: ">=0.0.1 <0.1.0"
---

# Ndigo application lifecycle

## Where apps come from

Two audiences, one command surface. Inside the Ndigo repository, `ndigo new`
scaffolds the next `apps/NN-ndigo-<slug>` example (the reading-order ladder).
For a standalone application, the extracted scaffolder lives at
`github.com/ndigo/create-ndigo-app` (0.x, not on npm; `npx create-ndigo-app`
arrives with the 1.0 publish) — clone it, run it, then use the commands below.
Either way, `ndigo add` and `ndigo verify` work inside the app.

## Decision table

| Goal                   | Command                                     |
| :--------------------- | :------------------------------------------ |
| New app (monorepo)     | `ndigo new <name> --preset api`             |
| New app (standalone)   | `create-ndigo-app` — clone `ndigo/create-ndigo-app`; not on npm yet |
| Run locally            | `ndigo dev [dir]`                           |
| Run supervised         | `ndigo serve [dir] --port 3000 --cluster 2` |
| Env template check     | `ndigo env [dir] --file .env.example`       |
| Config values          | `ndigo config get\|set\|list`               |
| Package versions       | `ndigo update [dir] --check`                |
| Environment health     | `ndigo doctor`                              |
| Available capabilities | `ndigo capabilities --json`                 |
| Install a capability   | `ndigo add <capability>` (plan); `--apply`  |
| Verify a capability    | `ndigo verify --capability <id>`            |
| Full verification      | `ndigo verify --full`                       |

## Capabilities

A capability is the installable unit of behaviour: one or more packages plus
wiring, files, and checks. `ndigo capabilities get <id> --json` is the fact
source for what it installs, which variables it needs, and what it will write.
`ndigo add <id>` prints the plan; `--apply` writes it; a second run is a no-op.
`ndigo verify --capability <id>` executes the capability's declared checks
against the live app — a named capability makes every declared check required
(missing scripts fail rather than skip).

## The script contract

`ndigo` fronts the app's `package.json` scripts, shell-free:
`serve`→`start`, `dev`→`dev` (fallback `start`), `build`→`build`, `test`→`test`,
`lint`→`lint`, `format`→`format`, `typecheck`→`typecheck`, `inspect`→`inspect`,
`openapi`→`openapi`, `db:*`→`db:*`. Keep each script a single command; shell
operators (`&&`, `|`) are rejected so OS signals reach the real process. One
script per target: a server-plus-browser app keeps `build` for the server and a
separate `web:build` for the client, because `build` cannot chain both.

## Sequence: new app to first route

1. `ndigo new my-app --preset api`
2. `cd apps/NN-ndigo-my-app && pnpm install` — the scaffold lands in `apps/NN-ndigo-<name>`.
3. Add a controller under `src/` and register it as an entry or source in the
   application assembly.
4. `ndigo inspect` — confirm the route and mapping appear.
5. `ndigo dev` — exercise it.
6. `ndigo test && ndigo lint && ndigo typecheck`.

## Traps

- **A route missing from `ndigo inspect` is not registered.** Boot does not
  scan every file; add the controller to the assembly.
- **Add a framework dependency by declaring it.** Write `@ndigo/<pkg>` into
  `package.json` and run `pnpm install`; `pnpm add` resolves against the public
  registry and 404s (mirrored consumers supply tarballs via workspace overrides).
- **`--json` is for machines.** `ndigo doctor --json`, `ndigo commands --json`,
  and `ndigo routes --json` emit one document; do not parse human output.
- **Config keys are declared and value-free.** `ndigo inspect` reports key,
  type, and presence only — never read secrets from it.
- **Inspect shows only what the app passes.** Jobs appear when the app passes
  its registry (`inspectApplication({ context, jobs: context.getValue(JOB_HANDLER_REGISTRY) })`),
  config keys only for `configurationClasses`.
- **`@property` does not convert types.** On a `@configuration` class the raw
  environment value is stored (declare `string | number` and coerce); only
  `@configurationProperties` runs the conversion service.
- **Set dotted config keys literally.** Env names are not canonicalized:
  `notifications.webhookUrl` needs that exact key (a config file, or
  `env 'notifications.webhookUrl=…'`), not `NOTIFICATIONS_WEBHOOKURL`.
- **A management auto-configuration can shadow the platform mapping.**
  `ManagementAutoConfiguration`'s metadata mapping claims every decorated route
  with only its own interceptors - the auth guard and feature gate stop running
  (an anonymous mutation succeeds). Override `handlerMappings()` to return `[]`.
- **Flag keys with `-` do not resolve from nested property objects.** The
  keypath parser rejects `-`, so `feature.incident-digest` is unreadable even
  when `feature` holds `{ 'incident-digest': true }`; prefer camelCase flag
  keys or a custom evaluator.
- **Advice processors in a preset app go through `configureBuilder`.** The
  resilience/telemetry guides show `new ApplicationBuilder(...).processors(...)`,
  but `createNodeApplication`/`createNodeContext` take it via
  `NodeApplicationInit.configureBuilder` - not a source in the configuration list.
- **Hosted features on Node:** compose `FeatureContextMountManager` +
  `FeatureRoutingRegistry`; the `createContext` factory must return an already
  **refreshed** `MetadataConfigApplicationContext` (a plain `newChild` cannot
  process `@configuration`), and the child gets its own `HANDLER_MAPPING` +
  `DISPATCHER`. The partition router hands over a bare `PathRoute` (copy
  `method` and `attributes`), and child routes are outside `inspect`/OpenAPI.
- **Rate limits are decoration-time literals**, and fixed-window buckets are
  keyed by `(windowMs, client)` only: give each surface a distinct window or
  they share one budget.
- **`@scheduled` tasks auto-start in every Node context** (HTTP, MCP stdio,
  tests) and are named `<entry>.<method>`; stop the scheduler in tests or
  guard the work.

## Verify

`ndigo inspect` lists the route; `ndigo doctor --json` exits 0; the app starts
under `ndigo dev`.

## Example prompt

> Scaffold a Ndigo API app named `orders` with one route. Start with the
> smallest version that runs: `ndigo new orders --preset api`, one controller,
> then `ndigo inspect` to confirm the route. Finish by running `ndigo test` and
> `ndigo lint` and report what passed.
