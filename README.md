<p align="center">
  <img src="https://github.com/ndigo/.github/raw/main/profile/assets/ndigo.svg" alt="Ndigo logo" width="120" height="120">
</p>

# Ndigo Skills

AI agent skills for building Ndigo applications. Install with:

```bash
npx skills add ndigo/ndigo-skills
```

Or via the Ndigo CLI:

```bash
ndigo ai init
```

## Skills

| Skill | Package | Description |
|---|---|---|
| `ndigo-agent` | @ndigo/mcp | Exposes an application's handlers as MCP tools and verifies the agent surface |
| `ndigo-app` | — | Scaffolds, runs, configures, and updates a Ndigo application |
| `ndigo-debug` | — | Diagnoses a failing Ndigo application with the CLI's introspection surfaces and live management endpoints |
| `ndigo-endpoint` | @ndigo/dispatcher | Adds and validates HTTP, WebSocket, and STOMP endpoints |
| `ndigo-model` | @ndigo/ai | Adds a bounded, provider-neutral model loop with streaming and structured output |
| `ndigo-persistence` | @ndigo/orm | Works with Ndigo entities, ORM schemas, journaled migrations, shared-file SQLite locks, and the transactional outbox |
| `ndigo-reactive` | @ndigo/signals | Adds reactive state with Ndigo signals, computed values, and effects |
| `ndigo-ui` | — | Uses the Ndigo UI design system, copy-in registry, and accessible form-associated components |
| `ndigo-upgrade` | — | Upgrades Ndigo packages and adapts an application to framework changes |
| `ndigo-verify` | — | Runs the project's verification lanes and interprets their output |
| `ndigo-views` | @ndigo/view | Shapes responses with views, targets, and content negotiation |

## Working on a skill

Each skill is a `<id>/SKILL.md` file whose frontmatter `name` matches its
directory. Keep skills at or below 120 lines so an agent can load one without
spending its context.

Frontmatter fields:

- `name` — required; matches the skill directory (`ndigo-<id>`).
- `description` — required; the first sentence is what the README table shows.
- `compatibility` — required; the compatible `@ndigo/*` framework range in
  npm style, for example `compatibility: ">=0.0.1 <0.1.0"`.
- `package` — optional; the workspace package the skill ships with, for
  example `package: "@ndigo/ui"`. The Ndigo monorepo emits such skills into
  that package's `skills/` directory (with the package's export index
  alongside), so an agent can read `node_modules/@ndigo/<pkg>/skills/<id>/SKILL.md`
  when the package is a direct dependency. Skills without the field ship only
  through the Ndigo CLI assets and the published mirror.

`skills.json` and the README table are generated — never edit them by hand:

```bash
node scripts/build-manifest.mjs
node scripts/check.mjs
```

`build-manifest.mjs` writes both from the frontmatter (including the command
references each skill teaches); `check.mjs` re-renders them and fails on
drift. CI runs the same check on every push and pull request.

## Compatibility

Skills track the Ndigo framework. Every skill declares the compatible
framework version range in its frontmatter (`compatibility`), and the
generated `skills.json` carries it for tools.

## Syncing into the monorepo

This repository is the canonical source. The Ndigo monorepo bundles a pinned
snapshot for offline `ndigo ai init`, and `tools/agent-content/build.mjs`
refuses to emit assets while that snapshot drifts from its lock.

1. Change the skills here and merge to `main`.
2. In a clean checkout of `ndigo`, run:

    ```bash
    pnpm agent-content:sync
    pnpm agent-content:build
    pnpm agent-content:check
    ```

3. Commit `tools/agent-content/skills/` and `skills.lock.json` with the change.

`pnpm agent-content:sync` reads the sibling `../ndigo-skills` checkout by
default; set `NDIGO_SKILLS_DIR` to point elsewhere. The source checkout must be
clean, so the commit recorded in `skills.lock.json` identifies the content
exactly.
