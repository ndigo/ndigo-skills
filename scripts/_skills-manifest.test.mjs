/**
 * Unit tests for the manifest reader and renderers.
 *
 * Run with `node --test`. These cover the parsing edges that `check.mjs` would
 * otherwise only surface as confusing manifest drift: CRLF frontmatter, the
 * trailing-newline line count, table-cell escaping, and command extraction.
 */
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { extractCommands, readSkills, renderManifest, renderReadmeTable } from './_skills-manifest.mjs';

/** A minimal valid skill file. */
function skillFile(id, body = '') {
    return [
        '---',
        `name: ${id}`,
        'description: A test skill. Use when testing.',
        'compatibility: ">=0.0.1 <0.1.0"',
        '---',
        '',
        `# ${id}`,
        '',
        body,
    ].join('\n');
}

/** Writes skill fixtures under a temporary root, then cleans them up. */
function fixture(files, run) {
    const root = mkdtempSync(join(tmpdir(), 'ndigo-skills-'));
    try {
        for (const [id, text] of Object.entries(files)) {
            mkdirSync(join(root, id), { recursive: true });
            writeFileSync(join(root, id, 'SKILL.md'), text);
        }
        return run(root);
    } finally {
        rmSync(root, { recursive: true, force: true });
    }
}

test('extractCommands reads inline spans, splits chains, and dedupes', () => {
    assert.deepEqual(extractCommands('`ndigo lint && ndigo test` then `ndigo lint`'), [
        'ndigo lint',
        'ndigo test',
    ]);
});

test('extractCommands normalizes a prompt and pnpm exec', () => {
    assert.deepEqual(extractCommands('`$ ndigo doctor` and `pnpm exec ndigo verify --full`'), [
        'ndigo doctor',
        'ndigo verify --full',
    ]);
});

test('extractCommands treats an escaped table pipe as an alternation', () => {
    assert.deepEqual(extractCommands('`ndigo config get\\|set\\|list`'), ['ndigo config get']);
});

test('extractCommands scans fenced blocks but skips comments', () => {
    assert.deepEqual(extractCommands('```bash\n# ndigo nope\nndigo dev\n```'), ['ndigo dev']);
});

test('extractCommands ignores prose about the CLI', () => {
    assert.deepEqual(extractCommands('`ndigo` fronts the package scripts'), []);
});

test('readSkills parses LF and CRLF frontmatter', () => {
    fixture(
        {
            'ndigo-lf': skillFile('ndigo-lf'),
            'ndigo-crlf': skillFile('ndigo-crlf').replace(/\n/gu, '\r\n'),
        },
        (root) => {
            const skills = readSkills(root);
            assert.deepEqual(
                skills.map((skill) => skill.id),
                ['ndigo-crlf', 'ndigo-lf']
            );
            assert.equal(skills[0].compatibility, '>=0.0.1 <0.1.0');
        }
    );
});

test('readSkills counts a trailing newline as no extra line', () => {
    const body = `${skillFile('ndigo-lines')}${'x\n'.repeat(100)}`;
    fixture({ 'ndigo-lines': body }, (root) => {
        const [skill] = readSkills(root);
        assert.equal(skill.lineCount, body.split('\n').length - 1);
    });
});

test('readSkills rejects a missing frontmatter block', () => {
    fixture({ 'ndigo-bad': '# no frontmatter\n' }, (root) => {
        assert.throws(() => readSkills(root), /missing its frontmatter block/u);
    });
});

test('renderReadmeTable escapes pipes in a description', () => {
    const table = renderReadmeTable([{ id: 'ndigo-a', package: undefined, description: 'A | B. More.' }]);
    assert.match(table, /\| A \\\| B \|/u);
});

test('renderManifest omits an undeclared package', () => {
    fixture({ 'ndigo-a': skillFile('ndigo-a') }, (root) => {
        const manifest = JSON.parse(renderManifest(readSkills(root)));
        assert.equal(manifest.skills[0].id, 'ndigo-a');
        assert.equal(manifest.skills[0].package, undefined);
    });
});
