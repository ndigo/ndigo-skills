# ndigo-skills — Agent Guidelines

Canonical authoring repository for Ndigo agent skills (`ndigo-*`). Each skill is a
`<id>/SKILL.md` whose frontmatter `name` matches its directory. Keep skills at
or below 120 lines.

## Commands

```bash
node scripts/build-manifest.mjs   # regenerate skills.json and the README table
node scripts/check.mjs            # validate frontmatter, length, naming, and generated artifacts
node --test                       # unit tests for the manifest scripts
```

## Conventions

- One directory per skill, named `ndigo-<id>`, frontmatter `name` matching the
  directory.
- Required frontmatter: `name`, `description`, and `compatibility` (an npm-style
  `@ndigo/*` range). Optional `package` names the workspace package a skill
  ships with (e.g. `package: "@ndigo/ui"`).
- When the framework minor version moves, bump `compatibility` in every skill
  together, then re-run `node scripts/build-manifest.mjs`.
- The shape rules are mirrored in the Ndigo monorepo
  (`tools/agent-content/_skills.mjs`); change both files together.
- Router-shaped content: verbs, traps, and an example prompt. Facts come from
  machine output, not prose.

## Syncing into the monorepo

This repo is the canonical source. The monorepo vendors a pinned snapshot.
After merging a skill change here, run in a clean `ndigo` checkout:

```bash
pnpm agent-content:sync && pnpm agent-content:build && pnpm agent-content:check
```

and commit the snapshot, lock, and regenerated outputs together.