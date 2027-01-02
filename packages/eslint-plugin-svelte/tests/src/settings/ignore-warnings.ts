import assert from 'assert';
import { before, describe, it } from 'node:test';
import plugin from '../../../src/index.js';
import { loadESLint, type ESLint as ESLintClass } from 'eslint';
import * as svelteParser from 'svelte-eslint-parser';

describe('ignore-warnings', () => {
	let ESLint: typeof ESLintClass;

	before(async () => {
		ESLint = await loadESLint({ useFlatConfig: true });
	});

	it('disable rules if ignoreWarnings: [ruleName]', async () => {
		const code = `
      {@html a+b}
      {@debug a}
      <script>
        a+b;
      </script>
      {@html a+b}
      {@debug a}
      `;

		const linter = new ESLint({
			baseConfig: {
				files: ['**'],
				languageOptions: {
					parser: svelteParser,
					ecmaVersion:"latest"
				},
				plugins: {
					svelte: plugin as never
				},
				rules: {
					'no-undef': 'error',
					'space-infix-ops': 'error',
					'svelte/no-at-html-tags': 'error',
					'svelte/no-at-debug-tags': 'error',
					'svelte/system': 'error'
				},
				settings: {
					svelte: {
						ignoreWarnings: ['no-undef', 'space-infix-ops', 'svelte/no-at-debug-tags']
					}
				},
				processor: 'svelte/svelte'
			},
			overrideConfigFile: true
		});
		const result = await linter.lintText(code, { filePath: 'test.svelte' });
		const messages = result[0].messages;

		assert.deepStrictEqual(
			messages.map((m) => ({ ruleId: m.ruleId, line: m.line })),
			[
				{
					ruleId: 'svelte/no-at-html-tags',
					line: 2
				},
				{
					ruleId: 'no-undef',
					line: 5
				},
				{
					ruleId: 'space-infix-ops',
					line: 5
				},
				{
					ruleId: 'no-undef',
					line: 5
				},
				{
					ruleId: 'svelte/no-at-html-tags',
					line: 7
				}
			]
		);
	});
	it('disable rules if ignoreWarnings: [regexp]', async () => {
		const code = `
      {@html a+b}
      {@debug a}
      <script>
        a+b;
      </script>
      {@html a+b}
      {@debug a}
      `;

		const linter = new ESLint({
			baseConfig: {
				files: ['**'],
				languageOptions: {
					parser: svelteParser,
					ecmaVersion:"latest"
				},
				plugins: {
					svelte: plugin as never
				},
				rules: {
					'no-undef': 'error',
					'space-infix-ops': 'error',
					'svelte/no-at-html-tags': 'error',
					'svelte/no-at-debug-tags': 'error',
					'svelte/system': 'error'
				},
				settings: {
					svelte: {
						ignoreWarnings: ['no-undef', '/debug/', '/^space/']
					}
				},
				processor: 'svelte/svelte'
			},
			overrideConfigFile: true
		});
		const result = await linter.lintText(code, { filePath: 'test.svelte' });
		const messages = result[0].messages;

		assert.deepStrictEqual(
			messages.map((m) => ({ ruleId: m.ruleId, line: m.line })),
			[
				{
					line: 2,
					ruleId: 'svelte/no-at-html-tags'
				},
				{
					ruleId: 'no-undef',
					line: 5
				},
				{
					ruleId: 'space-infix-ops',
					line: 5
				},
				{
					ruleId: 'no-undef',
					line: 5
				},
				{
					ruleId: 'svelte/no-at-html-tags',
					line: 7
				}
			]
		);
	});

	it('without settings', async () => {
		const code = `
      {@html a+b}
      {@debug a}
      <script>
        a+b;
      </script>
      {@html a+b}
      {@debug a}
      `;

		const linter = new ESLint({
			baseConfig: {
				files: ['**'],
				languageOptions: {
					parser: svelteParser,
					ecmaVersion:"latest"
				},
				plugins: {
					svelte: plugin as never
				},
				rules: {
					'svelte/system': 'error'
				},
				processor: 'svelte/svelte'
			},
			overrideConfigFile: true
		});
		const result = await linter.lintText(code, { filePath: 'test.svelte' });
		const messages = result[0].messages;

		assert.deepStrictEqual(
			messages.map((m) => ({ ruleId: m.ruleId, line: m.line })),
			[]
		);
	});
});
