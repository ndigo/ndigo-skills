/**
 * Shared reading and rendering for the skill manifest.
 *
 * `skills.json` and the README table are generated from the same frontmatter,
 * so a skill edit cannot leave one behind: `build-manifest.mjs` writes both,
 * and `check.mjs` re-renders and fails on drift. Stays dependency-free so CI
 * runs a bare `node scripts/check.mjs`.
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

export const MANIFEST_VERSION = 1;
export const MANIFEST_FILE = 'skills.json';
export const SCHEMA_FILE = 'skills.schema.json';

/** Skill ids are `ndigo-` prefixed directory names; mirrored in the JSON Schema. */
export const skillIdPattern = /^ndigo-[a-z0-9-]+$/u;

/** Skill `package` frontmatter values are workspace package names. */
export const packageNamePattern = /^@ndigo\/[a-z0-9-]+$/u;

/**
 * A valid `compatibility` frontmatter value: one or two npm-style comparators
 * over a concrete version (`~0.1.0`, `>=0.0.1 <0.1.0`).
 */
export const compatibilityPattern =
    /^(?:[~^>=<]*\s*)?v?\d+\.\d+\.\d+(?:[-+][\w.]+)?(?:\s+(?:[~^>=<]*\s*)?v?\d+\.\d+\.\d+(?:[-+][\w.]+)?)?$/u;

/**
 * One parsed skill.
 *
 * @typedef {object} Skill
 * @property {string} id - Directory name and frontmatter `name`.
 * @property {string} file - Absolute SKILL.md path.
 * @property {string} text - Raw file contents.
 * @property {number} lineCount - Total line count, for the size budget.
 * @property {string} name - Frontmatter `name`.
 * @property {string} description - Frontmatter `description`.
 * @property {string|undefined} package - Frontmatter `package`.
 * @property {string|undefined} compatibility - Frontmatter `compatibility`.
 * @property {string[]} commands - Command references the skill teaches.
 */

/**
 * Reads and parses every `<id>/SKILL.md` directory under `root`, sorted by id.
 *
 * @param root - Repository root holding the skill directories.
 * @returns {Skill[]} Skills in id order.
 */
export function readSkills(root) {
    const ids = readdirSorted(root);
    if (ids.length === 0) throw new Error(`no skills found in ${root}`);
    return ids.map((id) => {
        const file = join(root, id, 'SKILL.md');
        const text = readFileSync(file, 'utf8');
        const header = frontmatter(text, file);
        return {
            id,
            file,
            text,
            lineCount: countLines(text),
            name: optionalField(header, 'name'),
            description: optionalField(header, 'description'),
            package: optionalField(header, 'package'),
            compatibility: optionalField(header, 'compatibility'),
            commands: extractCommands(text),
        };
    });
}

/**
 * The command references a skill teaches, as written.
 *
 * Inline code spans and fenced-block lines are scanned; chains split on the
 * usual shell separators, and markdown's escaped table pipe (`\|`) is treated
 * as the alternation separator it represents (`get\|set\|list`). A `$` prompt
 * and the `pnpm exec` invocation form normalize to a bare `ndigo` segment, and
 * a lone `ndigo` (prose about the CLI) is not a command reference.
 * Placeholders and flags are kept verbatim — the list is descriptive, and the
 * Ndigo command-contract check stays the source of truth for whether a verb
 * exists.
 *
 * @param text - The SKILL.md contents.
 * @returns Command strings in document order, duplicates removed.
 */
export function extractCommands(text) {
    const commands = [];
    let fenced = false;
    for (const line of text.split('\n')) {
        if (/^\s*```/u.test(line)) {
            fenced = !fenced;
            continue;
        }
        const spans = [];
        if (fenced) {
            const raw = line.trim();
            if (raw !== '' && !raw.startsWith('#')) spans.push(raw);
        }
        for (const match of line.matchAll(/`([^`\n]+)`/gu)) spans.push(match[1]);
        for (const span of spans) {
            for (const segment of span.replace(/\\\|/gu, '|').split(/&&|\|\||;|\|/u)) {
                const command = normalize(segment);
                // A lone `ndigo` is prose about the CLI, not a command reference.
                if (command !== null && command !== 'ndigo' && !commands.includes(command)) commands.push(command);
            }
        }
    }
    return commands;
}

/**
 * Renders the manifest document.
 *
 * @param skills - Skills from {@link readSkills}.
 * @returns The manifest text, newline-terminated.
 */
export function renderManifest(skills) {
    const manifest = {
        $schema: `./${SCHEMA_FILE}`,
        version: MANIFEST_VERSION,
        skills: skills.map((skill) => ({
            id: skill.id,
            description: skill.description,
            ...(skill.package === undefined ? {} : { package: skill.package }),
            compatibility: skill.compatibility,
            commands: skill.commands,
        })),
    };
    return `${JSON.stringify(manifest, null, 2)}\n`;
}

/**
 * Renders the README skill table generated from the same manifest.
 *
 * The description column keeps the frontmatter's first sentence so the table
 * stays scannable; the full trigger text lives in the skill itself.
 *
 * @param skills - Skills from {@link readSkills}.
 * @returns The table block, newline-terminated.
 */
export function renderReadmeTable(skills) {
    const rows = skills.map(
        (skill) => `| \`${skill.id}\` | ${skill.package ?? '—'} | ${tableCell(firstSentence(skill.description))} |`
    );
    return ['| Skill | Package | Description |', '|---|---|---|', ...rows, ''].join('\n');
}

/**
 * The frontmatter value for an optional field.
 *
 * @param header - The frontmatter block without its `---` fences.
 * @param key - The field name.
 * @returns The trimmed value, or undefined when absent.
 */
function optionalField(header, key) {
    const raw = new RegExp(`^${key}:\\s*(.+)$`, 'mu').exec(header)?.[1]?.trim();
    return raw === undefined ? undefined : raw.replace(/^["']|["']$/gu, '');
}

/** The frontmatter block of a skill file, failing when the file has none. */
function frontmatter(text, file) {
    const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n/u.exec(text);
    if (match === null) throw new Error(`${file} is missing its frontmatter block`);
    return match[1];
}

/**
 * Collapses one shell segment into an `ndigo …` command reference.
 *
 * @param segment - A trimmed shell segment.
 * @returns The command string, or null when the segment is not an `ndigo` command.
 */
function normalize(segment) {
    const trimmed = segment
        .trim()
        .replace(/^\$\s+/u, '')
        .replace(/^pnpm exec\s+(?=ndigo(?:\s|$))/u, '');
    if (!/^ndigo(?:\s|$)/u.test(trimmed)) return null;
    return trimmed
        .split(/\s+/u)
        .filter((token, index) => index === 0 || !isShellMark(token))
        .join(' ');
}

/** Whether a token is a quoting or continuation mark rather than content. */
function isShellMark(token) {
    const bare = token.replace(/^['"`]+|['"`]+$/gu, '');
    return bare === '' || bare === '\\';
}

/** The first sentence of a frontmatter description, without its trailing period. */
function firstSentence(description) {
    return /^(.+?\.)(?:\s|$)/u.exec(description)?.[1]?.replace(/\.$/u, '') ?? description;
}

/** Physical line count: a trailing newline does not start another line. */
function countLines(text) {
    const lines = text.split('\n');
    return text.endsWith('\n') ? lines.length - 1 : lines.length;
}

/** One Markdown table cell: pipes escaped, line breaks flattened. */
function tableCell(value) {
    return String(value).replace(/\|/gu, '\\|').replace(/\r?\n/gu, ' ');
}

/** Skill directory names under `root` that hold a SKILL.md, sorted. */
function readdirSorted(root) {
    return readdirSync(root)
        .filter((entry) => statSync(join(root, entry)).isDirectory() && existsSync(join(root, entry, 'SKILL.md')))
        .sort();
}
