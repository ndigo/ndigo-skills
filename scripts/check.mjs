#!/usr/bin/env node
/**
 * Validates every skill in this repository.
 *
 * A skill is a `ndigo-<id>/SKILL.md` directory whose frontmatter `name` matches
 * the directory and carries a description, a `compatibility` range, and — for
 * the package-shipped skills — a valid `package`; it stays within the 120-line
 * budget that keeps one skill loadable without exhausting an agent's context.
 * `skills.json` and the README table are generated from the same frontmatter
 * (`scripts/build-manifest.mjs`), so this check re-renders both and fails on
 * drift: a stale manifest, a stale table, or a skill missing from either.
 * The install snippet must use the current CLI and the real repository.
 *
 * The shape rules are mirrored in the Ndigo monorepo
 * (`tools/agent-content/_skills.mjs`), which re-validates the vendored
 * snapshot because the lock pins content, not rules — change the rules in
 * both files together.
 *
 * Runs in CI (`node scripts/check.mjs`) and before syncing into the Ndigo
 * monorepo.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
    MANIFEST_FILE,
    compatibilityPattern,
    packageNamePattern,
    readSkills,
    renderManifest,
    renderReadmeTable,
    skillIdPattern,
} from './_skills-manifest.mjs';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const MAX_SKILL_LINES = 120;

const problems = [];
let skills;
try {
    skills = readSkills(ROOT);
} catch (error) {
    // A missing frontmatter block or an empty repository is a hard stop; there
    // is nothing to validate further.
    process.stderr.write(`✗ ${error.message}\n`);
    process.exit(1);
}

for (const skill of skills) {
    if (!skillIdPattern.test(skill.id)) {
        problems.push(`${skill.id}/SKILL.md: skill id must match ${skillIdPattern.source}`);
    }
    if (skill.name !== skill.id) problems.push(`${skill.id}/SKILL.md declares name '${skill.name}', expected '${skill.id}'`);
    if (skill.description === undefined || skill.description === '') {
        problems.push(`${skill.id}/SKILL.md is missing a description`);
    }
    if (skill.package !== undefined && !packageNamePattern.test(skill.package)) {
        problems.push(`${skill.id}/SKILL.md declares package '${skill.package}'; expected @ndigo/<lower-case-name>`);
    }
    if (skill.compatibility === undefined) {
        problems.push(`${skill.id}/SKILL.md is missing a compatibility range (README claims frontmatter declares one)`);
    } else if (!compatibilityPattern.test(skill.compatibility)) {
        problems.push(`${skill.id}/SKILL.md declares compatibility '${skill.compatibility}'; expected an npm-style range over a concrete version`);
    }
    if (skill.lineCount > MAX_SKILL_LINES) {
        problems.push(`${skill.id}/SKILL.md is ${skill.lineCount} lines; keep skills at or below ${MAX_SKILL_LINES}`);
    }
}

const readme = readFileSync(join(ROOT, 'README.md'), 'utf8');
for (const id of skills.map((skill) => skill.id)) {
    if (!readme.includes(`\`${id}\``)) problems.push(`README.md does not list ${id}`);
}

// Generated artifacts must be current: a hand-edited manifest or table hides
// real skill changes from every consumer that reads the machine form.
const renderedManifest = renderManifest(skills);
if (readFileSync(join(ROOT, MANIFEST_FILE), 'utf8') !== renderedManifest) {
    problems.push(`${MANIFEST_FILE} is stale; run \`node scripts/build-manifest.mjs\``);
}
if (!readme.includes(renderReadmeTable(skills))) {
    problems.push('README.md skill table is stale; run `node scripts/build-manifest.mjs`');
}

// Install command must use the current CLI and the real repository.
if (!readme.includes('npx skills add ndigo/ndigo-skills')) {
    problems.push('README.md install snippet must read `npx skills add ndigo/ndigo-skills`');
}
if (readme.includes('npx add-skill')) {
    problems.push('README.md uses the deprecated `npx add-skill` command');
}

if (problems.length > 0) {
    for (const problem of problems) process.stderr.write(`✗ ${problem}\n`);
    process.exitCode = 1;
} else {
    console.log(`ok ${skills.length} skills`);
}
