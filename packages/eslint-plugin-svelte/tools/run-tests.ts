/**
 * Runs every test in a single process.
 * `node --test` starts one process per file, which is much slower for this suite.
 *
 * Arguments are matched against the test file paths, e.g. `pnpm test indent`.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

const testRoot = fileURLToPath(new URL('../tests/src/', import.meta.url));
const patterns = process.argv.slice(2).filter((arg) => arg !== '--');

const files = fs
	.readdirSync(testRoot, { recursive: true, encoding: 'utf8' })
	.map((file) => file.split(path.sep).join('/'))
	.filter((file) => file.endsWith('.ts'))
	.filter((file) => patterns.length === 0 || patterns.some((pattern) => file.includes(pattern)))
	.sort();

if (files.length === 0) {
	throw new Error(`No test files found for: ${patterns.join(' ')}`);
}

for (const file of files) {
	await import(pathToFileURL(path.join(testRoot, file)).href);
}
