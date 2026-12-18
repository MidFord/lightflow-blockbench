'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {execFileSync} = require('node:child_process');

const root = fs.realpathSync(path.resolve(__dirname, '..'));
const guard = /^(?:artifacts|handoff|output|releases\/archive|Screenshots|\.lightflow-workspace|\.playwright-cli|\.workbench|\.worktrees|\.cinematic-media-qa|\.codex|\.agents|node_modules|blockbench_native_modules|tools\/lightflow-shader-lab|tools\/bedrock-world-map-lab|Reframed 0\.2\.0 - Release)(?:\/|$)/i;
const privateSegments = /(?:^|\/)(?:node_modules|__pycache__|local storage|user data|user-data|world-sessions|resultado-terreno|capturas-terreno|\.obsidian)(?:\/|$)/i;
const args = process.argv.slice(2);
assert.ok(args.length === 0 || (args.length === 1 && args[0] === '--public'), 'Use no flags or --public');
const publicTree = args.includes('--public');

function checkedFile(rel) {
    assert.equal(typeof rel, 'string', 'File path must be a string');
    assert.ok(rel && !rel.includes('\\') && !rel.includes('\0') && !path.posix.isAbsolute(rel), rel);
    assert.ok(!rel.split('/').some(name => !name || name === '..' || name === '.'), rel);
    assert.ok(!guard.test(rel) && !privateSegments.test(rel), 'Private install path: ' + rel);
    const full = path.resolve(root, rel);
    assert.ok(full.startsWith(root + path.sep), 'Path escapes checkout: ' + rel);
    assert.equal(fs.realpathSync(full), full, 'Linked file must not cross the source boundary: ' + rel);
    assert.ok(fs.statSync(full).isFile() && fs.statSync(full).size > 0, 'Missing or empty: ' + rel);
    return full;
}

const manifest = JSON.parse(fs.readFileSync(checkedFile('lightflow.manifest.json'), 'utf8').replace(/^\uFEFF/, ''));
const entries = [manifest.hub, ...manifest.modules];
const ids = new Set(entries.map(row => row.id)), files = new Set(entries.map(row => row.file));
assert.equal(ids.size, entries.length, 'Plugin IDs must be unique');
assert.equal(files.size, entries.length, 'Plugin paths must be unique');
assert.equal(manifest.hub.file, 'lightflow_hub.js', 'Keep the published Hub install URL');
const terrain = manifest.modules.find(row => row.id === 'bedrock_structure_studio');
assert.equal(terrain?.file, 'dist/bedrock_structure_studio.js', 'Keep the published Terrain install path');
checkedFile('bedrock_structure_studio.js');
for (const row of entries) {
    assert.equal(path.posix.basename(row.file), row.id + '.js', 'Blockbench filename must match its ID');
    checkedFile(row.file);
    for (const id of row.dependencies || []) assert.ok(ids.has(id), 'Unknown plugin dependency: ' + id);
}
if (manifest.artwork) checkedFile(manifest.artwork);
for (const doc of ['README.md', 'CONTRIBUTING.md', 'docs/README.md', 'docs/INSTALLATION.md', 'docs/REPOSITORY_LAYOUT.md']) checkedFile(doc);

if (publicTree) {
    const names = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'],
        {cwd: root, encoding: 'utf8', maxBuffer: 24e6}).split('\0').filter(Boolean);
    const flagged = names.filter(rel => guard.test(rel) || privateSegments.test(rel) ||
        /(?:^|\/)(?:20261015_auditar-uiux-de-lightflow\.md|.*\.(?:mcworld|cpuprofile))$/i.test(rel));
    assert.equal(flagged.length, 0, 'Private files listed by Git: ' + flagged.slice(0, 8).join(', '));
    console.log('PASS public-source boundary (' + new Set(names).size + ' tracked/unignored paths).');
}
console.log('PASS ' + entries.length + ' plugin paths, dependencies, stable entry filenames and shared documentation.');
