---
name: ndigo-verify
description: Runs the project's verification lanes and interprets their output. Use before finishing a change, when a check fails, or when choosing the narrowest verification.
compatibility: ">=0.0.1 <0.1.0"
---

# Verification

## Decision table

| Question                       | Command                                |
| :----------------------------- | :------------------------------------- |
| Types                          | `ndigo typecheck`                      |
| Lint and repo rules            | `ndigo lint`                           |
| Tests                          | `ndigo test`                           |
| Build                          | `ndigo build`                          |
| Environment / workspace health | `ndigo doctor`                         |
| Routes and mappings            | `ndigo inspect`, `ndigo routes --json` |
| CLI surface for an agent       | `ndigo commands --json`                |
| Catalog integrity              | `ndigo capabilities check`             |
| Capability apply plan          | `ndigo add <capability> --json`        |
| Capability verification        | `ndigo verify --capability <id>`       |
| Full verification              | `ndigo verify --full`                  |

`lint` and `typecheck` accept `--json` (`{ target, exitCode, stdout, stderr }`);
the other machine-readable commands emit one JSON document on stdout.

## Sequence

1. Run the narrowest check that exercises the change.
2. Read the exit code: `0` ok, `1` runtime/test failure, `2` usage.
3. Fix the cause, not the output. Never suppress a failing check to make the
   lane green.
4. For a capability, `ndigo capabilities check` must be green and the apply plan
   must have no `conflicts[]`; `--apply` exits `1` rather than writing a partial
   plan.
5. `ndigo verify --capability <id> --json` runs the declared checks; `--full`
   adds the app's typecheck, test, and lint lanes.
6. Finish with `ndigo lint && ndigo typecheck && ndigo test`.

## Traps

- **A failing lane is the reproduction.** Do not rerun it to confirm; use the
  output it already produced.
- **More than one TS project?** `tsc -b` accepts several project files, so
  `typecheck` can cover the server and the browser tree in one command
  (`tsc -b tsconfig.build.json web/tsconfig.json`) without a shell operator.
- **`MockHTTP` takes the path alone.** `mockHTTP.get('/incidents?tag=x')` is a
  404; pass query values with `.query({ tag: 'x' })`.
- **Node tests never run a browser entry.** Typechecking and bundling do not
  execute `web/*.ts`; only a jsdom harness does. An observer-only page shipped
  a load-time crash with 82 Node tests green.
- **jsdom needs the registry's shims.** Stub `ResizeObserver` and
  `Element.prototype.scrollTo` before importing Zag-based elements.
- **`bootBrowserEntry` awaits `entry()` once.** The module cache makes a second
  call in the same file a no-op; call `vi.resetModules()` between tests.
- **`bootNodeApp` skips `beforeStart`.** Every spec repeats `migrateOnBoot` +
  interceptor install; keep one app-side helper instead of copy-paste.
- **Browser telemetry has no memory exporter.** `configureBrowserTelemetry`
  exports through the console by default; in tests capture span records by
  spying on `console.dir`, or point `traceUrl` at a local fake collector.
- **Keep verify scripts off the durable database.** They boot the real app; set
  `RELAY_DB_URL=:memory:` before `createRelayApplication`, or a regenerated
  migration checksum makes `ndigo verify` fail on `./data/*.db` drift.
- **Multipart uploads:** send the raw body with the boundary header
  (`.rawBody(buffer).headers({ 'content-type': 'multipart/form-data; boundary=…' })`);
  the real parser runs, and `MockHTTP` accepts multipart limits.
- **Form posts are not JSON:** `.body({...})` sends JSON. For urlencoded or
  multipart, use `.rawBody()` with the matching `Content-Type`.
- **Script fronts propagate exit codes.** A green `ndigo test` means the app's
  script exited 0, not that the CLI inspected the results.
- **A plan conflict is not a warning.** `ndigo add --apply` writes nothing and
  exits `1`; `--force` is for reviewed differences, never for an unresolved
  variable.
- **Generated content is not hand-edited.** Registry files and
  `.agents/skills/` are regenerated; edit the source, then regenerate.
- **MCP stdio probes leak descendants if you kill only the direct child.** The verify
  probe and tests spawn `pnpm → sh → tsx → node src/mcp.ts`; stop the process group (or
  spawn node directly) and check `pgrep -f '[s]rc/mcp.ts'` after a verify run.

## Verify

Every lane you claim to have run is actually green in this session; report the
narrowest command that proves the change.

## Example prompt

> Run the narrowest verification for the change I just made, then the full lane
> (`ndigo lint`, `ndigo typecheck`, `ndigo test`). Report each command's exit
> code and anything you could not check.
