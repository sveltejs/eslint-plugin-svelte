import { createRule } from '../utils/index.js';
import { getSvelteContext } from '../utils/svelte-context.js';
import type { IgnoreItem } from '../shared/svelte-compile-warns/ignore-comment.js';
import {
	COMPILER_WARNING_CODES,
	getSvelteIgnoreItems,
	RUNTIME_WARNING_CODES
} from '../shared/svelte-compile-warns/ignore-comment.js';

/** Codes that Svelte v5 accepts in `svelte-ignore` comments. */
const SVELTE_IGNORE_CODES = new Set([...COMPILER_WARNING_CODES, ...RUNTIME_WARNING_CODES]);

export default createRule('no-legacy-svelte-ignore', {
	meta: {
		docs: {
			description: 'disallow legacy kebab-case codes in svelte-ignore comments',
			category: 'Best Practices',
			recommended: false
		},
		fixable: 'code',
		schema: [],
		messages: {
			unexpected: 'Use `{{newCode}}` instead of the legacy code `{{code}}`.'
		},
		type: 'suggestion',
		conditions: [
			{
				svelteVersions: ['5'],
				svelteFileTypes: ['.svelte']
			}
		]
	},
	create(context) {
		const sourceCode = context.sourceCode;
		if (!sourceCode.parserServices.isSvelte) {
			return {};
		}
		const runes = getSvelteContext(context)?.runes === true;

		for (const item of getSvelteIgnoreItems(context)) {
			if (item.code == null || !isLegacyCode(item)) {
				continue;
			}
			if (runes && !item.readInRunesMode) {
				// In runes mode, Svelte reads the codes after the first one without a comma as prose.
				continue;
			}
			context.report({
				loc: {
					start: sourceCode.getLocFromIndex(item.range[0]),
					end: sourceCode.getLocFromIndex(item.range[1])
				},
				messageId: 'unexpected',
				data: { code: item.code, newCode: item.codeForV5 },
				fix(fixer) {
					return fixer.replaceTextRange(item.range, item.codeForV5);
				}
			});
		}
		return {};
	}
});

/**
 * Checks whether the given item uses a legacy code that Svelte v5 replaces with a known code.
 * Svelte v5 does the same check before reporting `legacy_code`, and reports `unknown_code` otherwise:
 * https://github.com/sveltejs/svelte/blob/70afafe18e48a9973c5f711d62d87d088234655e/packages/svelte/src/compiler/utils/extract_svelte_ignore.js#L43-L57
 */
function isLegacyCode(item: IgnoreItem): boolean {
	return !SVELTE_IGNORE_CODES.has(item.code) && SVELTE_IGNORE_CODES.has(item.codeForV5);
}
