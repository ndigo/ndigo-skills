---
name: ndigo-persistence
description: Works with Ndigo entities, ORM schemas, journaled migrations, shared-file SQLite locks, and the transactional outbox. Use when adding a table or entity, generating or applying a migration, checking status, running multi-process stores, or wiring durable side effects.
compatibility: ">=0.0.1 <0.1.0"
package: "@ndigo/orm"
---

# Persistence and migrations

## Decision table

| Goal                              | Command                                                   |
| :-------------------------------- | :-------------------------------------------------------- |
| Add or change an entity           | edit the decorated entity, then `ndigo db generate [dir]` |
| Inspect pending state             | `ndigo db status [dir]`                                   |
| Apply migrations                  | `ndigo db migrate [dir]`                                  |
| Scaffold a hand-written migration | `ndigo db new [dir] <slug>`                               |
| Push or pull a schema             | `ndigo db push` / `ndigo db pull`                         |
| Browse data                       | `ndigo db studio`                                         |

## The contract

- Entities are the schema source. `db generate` diffs the committed snapshot
  and writes the next versioned migration plus the new snapshot.
- The journal (`_ndigo_migrations`) is the source of truth for applied state;
  `db status` reads it.
- `migrations.runOnBoot` is opt-in. Production rollouts run `db migrate` as a
  separate step unless the deployment contract says otherwise.
- Migration files are reviewed artifacts: generated SQL plus the snapshot.
- `@ndigo/orm` ships a version-matched export index at
  `node_modules/@ndigo/orm/docs/llms.txt` when installed as a dependency.

## Sequence

1. Change the entity.
2. `ndigo db generate` — review the SQL and the snapshot diff.
3. `ndigo db status` — confirm pending.
4. `ndigo db migrate`.
5. `ndigo db status` — confirm applied; run the app tests.

## Traps

- **Never hand-edit the snapshot** to "fix" drift; regenerate it.
- **An added `NOT NULL` column needs a default or two steps.** The generator
  refuses `NOT NULL` without a `DEFAULT` and writes no snapshot; add the column
  nullable, backfill, then rebuild it (or give it a default).
- **A new column breaks every entity literal.** Tests that build an `Incident`
  by hand stop typechecking; keep one fixture factory in the test tree.
- **`findPage` predicates are JSON-only.** `PageRequest.where` supports
  `jsonArrayContains` on JSON columns; filter a scalar column (an FK, a
  status) with a derived query instead (`findByIncidentIdOrderByIdAsc` on a
  `DrizzleDerivedQueryRepository`), which pushes both filter and order into
  SQL.
- **NULL checks and derived fields are manual.** No `IS NULL` predicate exists,
  so hiding nullable rows filters after the SQL page. `JSON.stringify` skips
  prototype getters: a derived response field needs an explicit `toJSON()`.
  Nullable columns still need a value on a new entity and in typed fixtures.
- **An explicit entity list must be updated.** When the app registers entities
  by hand (`ENTITIES` in `db-tools.ts`), a new entity is invisible - `db
  generate` reports no changes - until it is added there.
- **Destructive changes block generation** until reviewed. Read the DROP
  statements before passing an accept flag.
- **A missing adapter is not a database.** `ndigo db list` shows the registered
  adapters and the default; `--db <name>` selects among them.

## Shared-file SQLite and clusters

- `@ndigo/locks` ships only `InProcessLockDriver`/`WebLocksLockDriver` (Redis lives in
  `@ndigo/redis`): a multi-process SQLite app needs its own `LOCK_DRIVER` (lease table +
  fencing tokens); an app `@entry(LOCK_DRIVER)` replaces the auto-configured in-process one.
- libSQL's native `busy_timeout` blocks Node's event loop — keep it small (~100 ms),
  enable WAL, and retry `SQLITE_BUSY` in JS; `DrizzleDataSourceInit` has no pool/timeout
  option, so use a dedicated `@libsql/client` for background stores and touch every pooled
  connection if you set pragmas.
- Every boot takes the migration lease even when nothing is pending: concurrent slots hit
  "another migration run holds the lease" — wait and retry; a failed release can strand
  the lease for 60 s.
- `@scheduled({ lock })` releases after the run and `fixedRate` anchors per process: for
  cluster single-execution use cron + a retained per-fire claim key.

## Transactional outbox

- `LibSQLOutboxStore` must share the data-source client so `append()` joins `TRANSACTIONS.run()`;
  its DDL runs in the constructor (before migrations).
- `OutboxRelay` auto-starts when registered (no init opt-out — subclass or set
  `isAutoStartup = false` if the app owns start); shutdown calls `destroy()`, not `close()`.
- `JobOutboxPublisher` passes only `type`/`payload` (no `maxAttempts`/`timeoutMs`): enforce
  per-row retry and timeout inside the handler; `outbox.size()` counts unpublished rows only.

## Verify

`ndigo db status` shows the migration applied, and a test exercises the
repository path against the real schema.

## Example prompt

> Add a `customers` entity with a journaled migration. Start from the decorated
> entity, run `ndigo db generate`, review the SQL and the snapshot diff, apply
> with `ndigo db migrate`, and confirm with `ndigo db status`. Add one test
> that exercises the repository against the real schema.
