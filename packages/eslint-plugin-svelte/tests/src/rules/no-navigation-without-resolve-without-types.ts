import assert from 'assert';
import { Linter } from 'eslint';
import * as svelteParser from 'svelte-eslint-parser';
import * as tsParser from '@typescript-eslint/parser';
import rule from '../../../src/rules/no-navigation-without-resolve.js';

/** Lints a `<script lang="ts">` in strict mode without type information. */
function lint(script: string): (string | undefined)[] {
	const code = `<script lang="ts">
import { goto } from '$app/navigation';
import { resolve } from '$app/paths';
import type { ResolvedPathname } from '$app/types';
${script}
</script>`;
	return new Linter({ configType: 'flat' })
		.verify(
			code,
			{
				files: ['**/*.svelte'],
				languageOptions: { parser: svelteParser, parserOptions: { parser: tsParser } },
				plugins: { test: { rules: { navigation: rule as never } } },
				rules: { 'test/navigation': ['error', { strict: true }] }
			},
			'page.svelte'
		)
		.map((message) => message.messageId ?? message.message);
}

describe('no-navigation-without-resolve without type information', () => {
	const valid = [
		"goto(resolve<'/a'>('/a'));",
		"goto((resolve<'/a'>)('/a'));",
		"goto((resolve as typeof resolve)('/a'));",
		'function go(href: ResolvedPathname) { goto(href + "?tab=1"); goto(`${href}#top`); }',
		'const href: ResolvedPathname = get(); goto(href + "?tab=1");',
		'let { a = resolve("/home") }: { a?: ResolvedPathname } = $props(); goto(a); goto(a + "?b");',
		'let { a = get() }: { a?: ResolvedPathname } = $props(); goto(a + "?b");',
		'let { a: b = get() }: { a?: ResolvedPathname | undefined } = $props(); goto(b + "?b");',
		'let { b }: { b: ResolvedPathname | null } = $props(); goto(b);',
		'let { b }: { b?: ResolvedPathname | null | undefined } = $props(); goto(b);',
		'let { b }: { b: ResolvedPathname } = $props(); goto(b + "?b");',
		'goto(get() as ResolvedPathname | null);'
	];
	const invalid: [string, string][] = [
		// `null + '?b'` is not a resolved URL.
		['function go(href?: ResolvedPathname) { goto(href + "?tab=1"); }', 'strictUnknown'],
		['let { b }: { b?: ResolvedPathname } = $props(); goto(b + "?b");', 'strictUnknown'],
		['let { b }: { b: ResolvedPathname | null } = $props(); goto(b + "?b");', 'strictUnknown'],
		[
			'let { b = get() }: { b?: ResolvedPathname | null } = $props(); goto(b + "?b");',
			'strictUnknown'
		],
		['goto((get() as ResolvedPathname | null) ?? "/home");', 'rootRelative'],
		['let { b }: { b: ResolvedPathname | string } = $props(); goto(b);', 'strictUnknown'],
		['let { b }: { b: null } = $props(); goto(b);', 'strictUnknown'],
		['let { b = "/home" }: { b?: ResolvedPathname } = $props(); goto(b);', 'rootRelative']
	];
	for (const code of valid) {
		it(code, () => assert.deepStrictEqual(lint(code), []));
	}
	for (const [code, messageId] of invalid) {
		it(code, () => assert.deepStrictEqual(lint(code), [messageId]));
	}
});
