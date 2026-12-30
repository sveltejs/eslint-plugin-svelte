import assert from 'assert';
import { Linter } from 'eslint';
import * as svelteParser from 'svelte-eslint-parser';
import * as tsParser from '@typescript-eslint/parser';
import rule from '../../../src/rules/no-navigation-without-resolve.js';

/** Lints without type information, which would accept the return type of `resolve()` anyway. */
function lint(script: string): number[] {
	const code = `<script lang="ts">
import { goto } from '$app/navigation';
import { resolve } from '$app/paths';
import * as paths from '$app/paths';
${script}
</script>`;
	const messages = new Linter({ configType: 'flat' }).verify(
		code,
		{
			files: ['**/*.svelte'],
			languageOptions: { parser: svelteParser, parserOptions: { parser: tsParser } },
			plugins: { test: { rules: { navigation: rule as never } } },
			rules: { 'test/navigation': 'error' }
		},
		'page.svelte'
	);
	assert.ok(messages.every((message) => message.messageId === 'gotoWithoutResolve'));
	return messages.map((message) => message.line);
}

describe('no-navigation-without-resolve with explicit type arguments', () => {
	for (const code of [
		"const post = resolve<'/posts/[slug]'>; goto(post('/posts/[slug]', { slug: 'a' }));",
		"const post = paths.resolve<'/posts/[slug]'>; goto(post('/posts/[slug]', { slug: 'a' }));",
		"const post = (resolve as typeof resolve)<'/a'>; const alias = post; goto(alias('/a'));",
		"goto(resolve<'/a'>('/a'));",
		"goto((resolve<'/a'>)('/a'));"
	]) {
		it(code, () => assert.deepStrictEqual(lint(code), []));
	}
	for (const code of [
		"const other = <T,>(path: T) => path; const post = other<'/a'>; goto(post('/a'));",
		"let post = resolve<'/a'>; post = (path) => path; goto(post('/a'));"
	]) {
		it(code, () => assert.deepStrictEqual(lint(code), [5]));
	}
});
