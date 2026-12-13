#!/usr/bin/env node
/**
 * Regenerates `skills.json` and the README skill table from frontmatter.
 *
 * Both artifacts are derived from the `<id>/SKILL.md` files, so a skill edit
 * cannot leave one behind. Run this after changing a skill; `check.mjs`
 * re-renders both and fails when they are stale. The README table replaces
 * the block under `## Skills` — everything else in the file is untouched.
 *
 * Usage:
 *   node scripts/build-manifest.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { MANIFEST_FILE, readSkills, renderManifest, renderReadmeTable } from './_skills-manifest.mjs';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const README = join(ROOT, 'README.md');

const skills = readSkills(ROOT);
writeFileSync(join(ROOT, MANIFEST_FILE), renderManifest(skills), 'utf8');
writeFileSync(README, readmeWithTable(readFileSync(README, 'utf8'), renderReadmeTable(skills)), 'utf8');
console.log(`manifest: ${skills.length} skills → ${MANIFEST_FILE} + README table`);

/**
 * Replaces the table block under the `## Skills` heading.
 *
 * @param readme - The README contents.
 * @param table - The rendered table block from {@link renderReadmeTable}.
 * @returns The updated README text.
 */
function readmeWithTable(readme, table) {
    const heading = readme.indexOf('## Skills');
    if (heading === -1) throw new Error('README.md has no `## Skills` heading');
    const start = indexOfTableStart(readme, heading);
    const end = indexOfTableEnd(readme, start);
    return `${readme.slice(0, start)}${table}${readme.slice(end)}`;
}

/** The first table line after the heading. */
function indexOfTableStart(readme, from) {
    const match = /^\|[^\n]*$/mu.exec(readme.slice(from));
    if (match === null) throw new Error('README.md has no skill table under `## Skills`');
    return from + match.index;
}

/** Just past the last consecutive table line, so following prose is kept. */
function indexOfTableEnd(readme, start) {
    const lines = readme.slice(start).split('\n');
    let taken = 0;
    while (taken < lines.length && lines[taken].startsWith('|')) taken++;
    return start + lines.slice(0, taken).join('\n').length + 1;
}
