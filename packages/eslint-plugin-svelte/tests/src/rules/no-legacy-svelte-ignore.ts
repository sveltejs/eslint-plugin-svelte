import assert from 'assert';
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
import { VERSION as SVELTE_VERSION } from 'svelte/compiler';
import semver from 'semver';
import { RuleTester } from '../../utils/eslint-compat.js';
import rule from '../../../src/rules/no-legacy-svelte-ignore.js';
import { COMPILER_WARNING_CODES } from '../../../src/shared/svelte-compile-warns/ignore-comment.js';
import { loadTestCases } from '../../utils/utils.js';

const tester = new RuleTester({
	languageOptions: {
		ecmaVersion: 'latest',
		sourceType: 'module'
	}
});

tester.run('no-legacy-svelte-ignore', rule as any, loadTestCases('no-legacy-svelte-ignore'));

describe('no-legacy-svelte-ignore: COMPILER_WARNING_CODES', () => {
	it('should match the warning codes in the Svelte compiler', function () {
		if (!semver.satisfies(SVELTE_VERSION, '>=5')) {
			this.skip();
		}
		const require = createRequire(import.meta.url);
		const warnings = fs.readFileSync(
			path.join(path.dirname(require.resolve('svelte/package.json')), 'src/compiler/warnings.js'),
			'utf8'
		);
		const list = /export const codes\s*=\s*\[([^\]]*)\]/u.exec(warnings)?.[1];
		assert.ok(list, 'codes not found in svelte/src/compiler/warnings.js');
		const codes = [...list.matchAll(/'([^']+)'/gu)].map((m) => m[1]);
		assert.deepStrictEqual([...COMPILER_WARNING_CODES].sort(), codes.sort());
	});
});
